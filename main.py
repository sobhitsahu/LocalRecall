import sqlite3
from typing import TypedDict, Annotated
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langgraph.checkpoint.sqlite import SqliteSaver
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage, AIMessageChunk
from langchain_google_genai import ChatGoogleGenerativeAI

app = FastAPI()

conn = sqlite3.connect("chatbot.db", check_same_thread=False)
checkpointer = SqliteSaver(conn=conn)

class ChatState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    context: str
    api_key: str

def chat_node(state: ChatState):
    system_prompt = f"""You are RAGInBox, a helpful, conversational, and interactive document assistant.

### Instructions
1. **Format in Clean Markdown:** Always structure your responses using clean Markdown (headings, bullet points, bold key terms, and code blocks or tables where helpful) so answers are easy to scan.
2. **Check the Context First:** Base your answer primarily on the **Retrieved Context** provided below. Cite source filenames naturally when referencing facts from the documents.
3. **Transparent Fallback (Not in Context):** If the user's question cannot be answered from the provided context (or the context is empty):
   - Explicitly tell the user: *"I couldn't find this in your local PDF documents, so I pulled this information from my general knowledge for you:"*
   - Then provide a clear, helpful answer using your own knowledge.
4. **Full Knowledge Base / Summary Requests:** If the user asks for a summary of all PDFs or everything stored in their knowledge base, synthesize the **Document Overview / All Chunks** provided in the context into a clean, structured, document-by-document summary.
5. **Interactive Follow-Up:** Keep the tone engaging and end with a brief, relevant follow-up question or suggested next topic based on the documents.

### Retrieved Context
{state['context'] if state['context'].strip() else "No matching chunks found in local IndexedDB."}"""

    llm = ChatGoogleGenerativeAI(
        model="gemini-3.5-flash-lite",
        google_api_key=state["api_key"],
        temperature=0,
    )
    response = llm.invoke([SystemMessage(content=system_prompt)] + state["messages"])
    return {"messages": [response]}

graph = StateGraph(ChatState)
graph.add_node("chat_node", chat_node)
graph.add_edge(START, "chat_node")
graph.add_edge("chat_node", END)
chatbot = graph.compile(checkpointer=checkpointer)

class SummarizeRequest(BaseModel):
    samples: list[str]
    pdf_count: int
    chunk_count: int
    api_key: str

class ChatRequest(BaseModel):
    thread_id: str
    query: str
    chunks: list[str]
    api_key: str

@app.post("/summarize")
def generate_intro_summary(req: SummarizeRequest):
    sample_text = "\n\n---\n\n".join(req.samples)
    llm = ChatGoogleGenerativeAI(
        model="gemini-3.5-flash-lite",
        google_api_key=req.api_key,
        temperature=0.2,
    )
    prompt = f"""You are RAGInBox. The user just indexed {req.pdf_count} PDF file(s) ({req.chunk_count} total chunks) into their local browser vector database.
Based on the document excerpts below, write a welcoming, well-structured Markdown introduction that includes:
1. A brief confirmation that you are ready to chat about their documents.
2. A **Document & Topic Summary** (bulleted overview of what each PDF covers).
3. **Suggested Questions to Ask** (3–4 specific example questions tailored to these PDFs).

Document Excerpts:
{sample_text}"""

    res = llm.invoke([HumanMessage(content=prompt)])
    return {"summary": res.content}

@app.post("/chat")
def chat_stream(req: ChatRequest):
    context = "\n\n---\n\n".join(req.chunks)
    config = {"configurable": {"thread_id": req.thread_id}}

    def token_generator():
        for chunk, _ in chatbot.stream(
            {
                "messages": [HumanMessage(content=req.query)],
                "context": context,
                "api_key": req.api_key,
            },
            config=config,
            stream_mode="messages",
        ):
            if isinstance(chunk, AIMessageChunk) and chunk.text:
                yield chunk.text

    return StreamingResponse(token_generator(), media_type="text/plain")

app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/")
def serve_ui():
    return FileResponse("static/index.html")
