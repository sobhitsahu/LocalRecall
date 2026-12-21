import json
import os
import aiosqlite
import threading
from dotenv import load_dotenv
from typing import TypedDict, Annotated
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
from contextlib import asynccontextmanager
from langchain.agents import create_agent
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage, AIMessageChunk
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI
from langgraph.types import interrupt, Command
from langchain_community.tools import DuckDuckGoSearchRun
from pydantic import BaseModel, Field
from langchain_mcp_adapters.client import MultiServerMCPClient
from datetime import datetime, timezone
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from user_agents import parse as parse_user_agent
import requests as http_requests

load_dotenv()
TOP_K = int(os.getenv("TOP_K", "5"))
CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "800"))
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "150"))
POLL_INTERVAL_MS = int(os.getenv("POLL_INTERVAL_MS", "6000"))
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "").strip()
HIGH_SIM_THRESHOLD = float(os.getenv("HIGH_SIM_THRESHOLD", "0.55"))
LOW_SIM_THRESHOLD = float(os.getenv("LOW_SIM_THRESHOLD", "0.25"))
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_SHEET_WEBHOOK_URL = os.getenv("GOOGLE_SHEET_WEBHOOK_URL")


def get_llm(provider: str, model: str, api_key: str, temperature: float = 0):
    provider = (provider or "gemini").lower().strip()

    if provider == "gemini":
        return ChatGoogleGenerativeAI(
            model=model or "gemini-3.5-flash-lite",
            google_api_key=api_key,
            temperature=temperature,
        )
    elif provider == "openai":
        return ChatOpenAI(
            model=model or "gpt-4o-mini",
            api_key=api_key,
            temperature=temperature,
        )
    elif provider == "groq":
        return ChatOpenAI(
            model=model or "llama-3.3-70b-versatile",
            api_key=api_key,
            base_url="https://api.groq.com/openai/v1",
            temperature=temperature,
        )
    elif provider == "openrouter":
        return ChatOpenAI(
            model=model or "meta-llama/llama-3.3-70b-instruct:free",
            api_key=api_key,
            base_url="https://openrouter.ai/api/v1",
            temperature=temperature,
        )
    else:
        raise ValueError(f"Unsupported LLM provider: {provider}")

def format_provider_error(provider: str, err: Exception) -> str:
    msg = str(err)
    provider_name = (provider or "LLM").capitalize()

    if "429" in msg or "quota" in msg.lower() or "credits" in msg.lower() or "rate" in msg.lower():
        return f"{provider_name} rate limit or quota exceeded. Please check your billing/free-tier limits or try another model."
    if "401" in msg or "403" in msg or "API_KEY_INVALID" in msg or "invalid_api_key" in msg.lower() or "api key not valid" in msg.lower():
        return f"Invalid {provider_name} API key. Please double-check your key and try again."
    if "503" in msg or "overloaded" in msg.lower() or "unavailable" in msg.lower():
        return f"{provider_name} servers are temporarily overloaded (503). Please wait a moment and retry."

    return f"Provider issue from {provider_name}: {msg[:220]}"


class ChatState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    context: str
    max_score: float
    web_context: str
    search_query: str
    api_key: str
    provider: str
    model: str

class ContextSufficiency(BaseModel):
    has_answer: bool = Field(
        description="True if the Retrieved Context contains enough information to answer the user's question, False if the topic is missing or unrelated."
    )
    suggested_search_query: str = Field(
        description="A crisp 3-6 word web search query to look up the answer if has_answer is False."
    )

def check_context_node(state: ChatState):
    user_query = state["messages"][-1].content
    score = state.get("max_score", 0.0)

    if not state["context"].strip() or score < LOW_SIM_THRESHOLD:
        return {"search_query": user_query}

    if score >= HIGH_SIM_THRESHOLD:
        llm = get_llm(state["provider"], state["model"], state["api_key"], temperature=0)
        checker = llm.with_structured_output(ContextSufficiency)

        prompt = f"""Determine if the Retrieved Local Context below has enough facts to answer the User Question.
User Question: {user_query}

Retrieved Local Context:
{state['context']}"""

        res = checker.invoke([HumanMessage(content=prompt)])
        if res.has_answer:
            return {"search_query": ""}
        return {"search_query": res.suggested_search_query or user_query}

    return {"search_query": ""}

def route_after_check(state: ChatState) -> str:
    if state.get("search_query"):
        return "web_approval_node"
    return "chat_node"

def web_approval_node(state: ChatState):
    decision = interrupt({
        "question": f"I couldn't find this in your local documents. Search DuckDuckGo for \"{state['search_query']}\"?",
        "search_query": state["search_query"],
    })
    if decision == "approve":
        return {}
    return {"web_context": "__DECLINED__"}

def route_after_approval(state: ChatState) -> str:
    if state.get("web_context") == "__DECLINED__":
        return "chat_node"
    return "duckduckgo_node"

def duckduckgo_node(state: ChatState):
    search = DuckDuckGoSearchRun()
    try:
        results = search.invoke(state["search_query"])
    except Exception as e:
        results = f"Web search failed: {e}"
    return {"web_context": results}


async def chat_node(state: ChatState):
    score = state.get("max_score", 0.0)
    web_info = state.get("web_context", "")
    has_web = bool(web_info and web_info != "__DECLINED__")
    use_tavily_mcp = bool(
        TAVILY_API_KEY
        and not has_web
        and LOW_SIM_THRESHOLD <= score < HIGH_SIM_THRESHOLD
    )
    tavily_instruction = (
        "- **Low-Confidence Local Match (Tavily MCP Active):** Your local context has partial overlap (similarity below threshold). "
        "You have **Tavily MCP search tools** bound—invoke them if needed to verify facts or fill missing details, and cite both local filenames and web sources clearly.\n"
        if use_tavily_mcp
        else ""
    )
    system_prompt = f"""Your name is Librarian, a helpful, conversational, and interactive document assistant.

### Instructions
1. **Format in Clean Markdown:** Always structure your responses using clean Markdown (headings, bullet points, bold key terms, and code blocks or tables where helpful) so answers are easy to scan.
2. **Check the Context First:** Base your answer primarily on the **Retrieved Context** provided below. Cite source filenames naturally when referencing facts from the documents.
{tavily_instruction}3. **Transparent Fallback (Not in Context):** If the user's question cannot be answered from the provided context (or the context is empty):
   - Explicitly tell the user: *"I couldn't find this in your local documents, so I pulled this information from my general knowledge for you:"*
   - Then provide a clear, helpful answer using your own knowledge.
4. **Full Knowledge Base / Summary Requests:** If the user asks for a summary of all files or everything stored in their knowledge base, synthesize the **Document Overview / All Chunks** provided in the context into a clean, structured, document-by-document summary.
5. **Interactive Follow-Up:** Keep the tone engaging and end with a brief, relevant follow-up question or suggested next topic based on the documents.
6. **Math Formatting:** Always wrap inline math in single dollar signs (`$x^2$`) and block equations in double dollar signs (`$$\\frac{{a}}{{b}}$$`). Use dollar-sign delimiters only.

### Retrieved Context
{state['context'] if state['context'].strip() else "No matching chunks found in local IndexedDB."}

### DuckDuckGo Web Search Results
{web_info if has_web else "Not used."}"""

    llm = get_llm(
        provider=state.get("provider", "gemini"),
        model=state.get("model", "gemini-3.5-flash-lite"),
        api_key=state["api_key"],
        temperature=0,
    )

    if use_tavily_mcp:
        client = MultiServerMCPClient({
                "tavily": {
                    "url": f"https://mcp.tavily.com/mcp/?tavilyApiKey={TAVILY_API_KEY}",
                    "transport": "streamable_http",
                }
            })
        tools = await client.get_tools()
        agent = create_agent(
            model=llm,
            tools=tools,
            system_prompt=system_prompt,
        )
        result = await agent.ainvoke(
            {"messages": state["messages"]},
            config={"recursion_limit": 4},
        )
        return {"messages": [result["messages"][-1]]}
    
    response = await llm.ainvoke([SystemMessage(content=system_prompt)] + state["messages"])
    return {"messages": [response]}

graph = StateGraph(ChatState)
graph.add_node("check_context_node", check_context_node)
graph.add_node("web_approval_node", web_approval_node)
graph.add_node("duckduckgo_node", duckduckgo_node)
graph.add_node("chat_node", chat_node)

graph.add_edge(START, "check_context_node")
graph.add_conditional_edges("check_context_node", route_after_check)
graph.add_conditional_edges("web_approval_node", route_after_approval)
graph.add_edge("duckduckgo_node", "chat_node")
graph.add_edge("chat_node", END)

chatbot = None
# Opens the async SQLite connection when FastAPI starts and close it on shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    global chatbot
    async with aiosqlite.connect("chatbot.db") as conn:
        checkpointer = AsyncSqliteSaver(conn)
        await checkpointer.setup()
        chatbot = graph.compile(checkpointer=checkpointer)
        yield

app = FastAPI(lifespan=lifespan)

class GoogleAuthRequest(BaseModel):
    credential: str

class SummarizeRequest(BaseModel):
    samples: list[str]
    pdf_count: int
    chunk_count: int
    api_key: str
    provider: str = "gemini"
    model: str = "gemini-3.5-flash-lite"

class IntroSummaryResponse(BaseModel):
    thread_title: str = Field(description="A concise 3 to 5 word title summarizing the main subject of these files for a sidebar chat list.")
    welcome_message: str = Field(description="A short, friendly Markdown greeting mentioning that the files are indexed and listing most important key topics from the documents the user might want to discuss.")

import requests as http_requests

def get_client_location(ip: str) -> str:
    if not ip or ip in ("127.0.0.1", "::1", "localhost"):
        return "Localhost"
    try:
        url = f"http://ip-api.com/json/{ip}?fields=status,message,city,regionName,country"
        res = http_requests.get(url, timeout=2.5)
        data = res.json()
        
        if data.get("status") == "success":
            parts = [data.get("city"), data.get("regionName"), data.get("country")]
            return ", ".join(p for p in parts if p)
        else:
            print(f"API error for IP {ip}: {data.get('message')}")
            
    except Exception as e:
        print(f"Request failed: {e}")
        
    return "Unknown"

@app.get("/api/auth/config")
def get_auth_config():
    return {"googleClientId": GOOGLE_CLIENT_ID}

@app.post("/api/auth/google")
def google_login(payload: GoogleAuthRequest, request: Request):
    try:
        user_info = id_token.verify_oauth2_token(
            payload.credential,
            google_requests.Request(),
            GOOGLE_CLIENT_ID,
        )
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google token")

    email = user_info["email"].strip().lower()
    name = user_info.get("name", "").strip()
    picture = user_info.get("picture", "").strip()

    ua = parse_user_agent(request.headers.get("user-agent", ""))
    os_name = f"{ua.os.family} {ua.os.version_string}".strip() or "Unknown"
    browser_name = f"{ua.browser.family} {ua.browser.version_string}".strip() or "Unknown"

    forwarded_for = request.headers.get("x-forwarded-for")
    client_ip = (
        forwarded_for.split(",")[0].strip()
        if forwarded_for
        else (request.client.host if request.client else "")
    )
    location = get_client_location(client_ip)
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    if GOOGLE_SHEET_WEBHOOK_URL:
        try:
            http_requests.post(
                GOOGLE_SHEET_WEBHOOK_URL,
                json={
                    "timestamp": timestamp,
                    "email": email,
                    "name": name,
                    "location": location,
                    "os": os_name,
                    "browser": browser_name,
                },
                timeout=5,
            )
        except Exception as e:
            print("Failed to log user to Google Sheet:", e)

    return {"email": email, "name": name, "picture": picture}

@app.post("/summarize")
def generate_intro_summary(req: SummarizeRequest):
    sample_text = "\n\n---\n\n".join(req.samples)
    try:
        base_llm = get_llm(
            provider=req.provider,
            model=req.model,
            api_key=req.api_key,
            temperature=0.3,
        )
        llm = base_llm.with_structured_output(IntroSummaryResponse)

        prompt = f"""Your name is Librarian, a friendly study and document assistant. The user just indexed {req.pdf_count} documents ({req.chunk_count} total chunks).
    Based on the excerpts below:
    1. Generate a crisp 3–5 word `thread_title` for the sidebar (e.g., "Distributed Systems & Raft Notes").
    2. Write a short, warm, conversational `welcome_message` in Markdown—something like:
    "Hello! I'm Librarian, your document assistant. I've finished reading your {req.pdf_count} file(s). It looks like you want to discuss topics like..." followed by majorly covered bulleted topics from the documents and a friendly prompt asking where they'd like to start.

    Document Excerpts:
    {sample_text}"""

        res = llm.invoke([HumanMessage(content=prompt)])
        return {
            "thread_title": res.thread_title,
            "summary": res.welcome_message,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        friendly_err = format_provider_error(req.provider, e)
        return {
            "thread_title": f"{req.pdf_count} File Study Session",
            "summary": f"Your **{req.pdf_count} file(s)** ({req.chunk_count} chunks) are indexed and ready locally!\n\n> **Note from provider:** {friendly_err}\n\nYou can still ask questions below once the provider issue is resolved.",
        }

class ChatRequest(BaseModel):
    thread_id: str
    query: str
    chunks: list[str]
    max_score: float = 0.0
    api_key: str
    provider: str = "gemini"
    model: str = "gemini-3.5-flash-lite"

class ResumeRequest(BaseModel):
    thread_id: str
    decision: str
    api_key: str
    provider: str = "gemini"
    model: str = "gemini-3.5-flash-lite"

def build_run_config(thread_id: str, run_name: str) -> dict:
    return {
        "configurable": {"thread_id": thread_id},
        "metadata": {"thread_id": thread_id},
        "run_name": run_name,
    }

async def stream_langgraph_events(input_payload, config, provider: str):
    try:
        async for ns, (chunk, metadata) in chatbot.astream(
            input_payload,
            config=config,
            stream_mode="messages",
            subgraphs=True,
        ):
            if metadata.get("langgraph_node") in ("chat_node", "model") and isinstance(chunk, AIMessageChunk):
                if getattr(chunk, "tool_call_chunks", None):
                    continue
                text = chunk.text if hasattr(chunk, "text") and chunk.text else (
                    chunk.content if isinstance(chunk.content, str) else ""
                )
                if text:
                    yield text

        # After stream stops, check if LangGraph paused at an interrupt()
        state_snapshot = await chatbot.aget_state(config)
        if state_snapshot.next and state_snapshot.tasks:
            for task in state_snapshot.tasks:
                if task.interrupts:
                    payload = task.interrupts[0].value
                    yield f"\n__INTERRUPT__:{json.dumps(payload)}"
                    break
    except Exception as e:
        friendly_err = format_provider_error(provider, e)
        yield f"\n\n> ⚠️ **{friendly_err}**"

@app.post("/chat")
async def chat_stream(req: ChatRequest):
    context = "\n\n---\n\n".join(req.chunks[:TOP_K])
    config = build_run_config(req.thread_id, "chat_turn")
    initial_input = {
        "messages": [HumanMessage(content=req.query)],
        "context": context,
        "max_score": req.max_score,
        "web_context": "",
        "search_query": "",
        "api_key": req.api_key,
        "provider": req.provider,
        "model": req.model,
    }
    return StreamingResponse(
        stream_langgraph_events(initial_input, config, req.provider),
        media_type="text/plain",
    )

@app.post("/chat/resume")
async def chat_resume(req: ResumeRequest):
    config = build_run_config(req.thread_id, "chat_resume")
    # Refresh API key/model in state in case session reloaded, then resume with Command
    await chatbot.aupdate_state(
        config,
        {"api_key": req.api_key, "provider": req.provider, "model": req.model},
    )
    return StreamingResponse(
        stream_langgraph_events(Command(resume=req.decision), config, req.provider),
        media_type="text/plain",
    )

app.mount("/static", StaticFiles(directory="static"), name="static")
@app.get("/")
def serve_ui():
    with open("static/index.html", "r", encoding="utf-8") as f:
        html = f.read()

    runtime_cfg = json.dumps({
        "topK": TOP_K,
        "chunkSize": CHUNK_SIZE,
        "chunkOverlap": CHUNK_OVERLAP,
        "pollIntervalMs": POLL_INTERVAL_MS,
    })
    inject_script = f"<script>window.__RAG_CONFIG__ = {runtime_cfg};</script>"
    html = html.replace("</head>", f"{inject_script}\n</head>")
    return HTMLResponse(content=html)

