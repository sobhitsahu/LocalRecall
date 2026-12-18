import React, { useState } from 'react';
import ThreadItem from './ThreadItem';
import SettingsMenu from './SettingsMenu';
import './sidebar.css';

export default function Sidebar({
  threads,
  activeId,
  onSelectThread,
  onCreateThread,
  onDeleteThread,
  // Later, pass these props from App.jsx when wiring real handlers:
  // mcpEnabled,
  // onToggleMcp,
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mcpEnabled, setMcpEnabled] = useState(false); // Temporary local state until wired to App.jsx

  // Add future settings here as simple objects (type: 'toggle' or 'action')
  const settingsConfig = [
    {
      id: 'mcp-server',
      type: 'toggle',
      label: 'MCP Server',
      checked: mcpEnabled,
      onChange: (nextVal) => {
        setMcpEnabled(nextVal);
        // TODO: Hook up your MCP Server handler here later:
        // onToggleMcp?.(nextVal);
      },
    },
    // Example for future expansion:
    // {
    //   id: 'web-search',
    //   type: 'toggle',
    //   label: 'Web Search Fallback',
    //   checked: webSearchEnabled,
    //   onChange: setWebSearchEnabled,
    // },
  ];

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      {/* Top Section: Logo + Title + Collapse Button */}
      <div className="sidebar-header">
        <div className="brand-row">
          <button
            type="button"
            className="logo-expand-btn"
            onClick={() => isCollapsed && setIsCollapsed(false)}
            title={isCollapsed ? 'Expand sidebar' : 'LocalRecall'}
          >
            <img
              src="/static/logo.png"
              alt="LocalRecall Logo"
              className="brand-logo"
            />
          </button>

          {!isCollapsed && (
            <>
              <h2>
                Local<span className="brand-recall">Recall</span>
              </h2>
              <button
                type="button"
                className="collapse-btn"
                onClick={() => setIsCollapsed(true)}
                title="Minimize sidebar"
                aria-label="Minimize sidebar"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="9" y1="3" x2="9" y2="21" />
                </svg>
              </button>
            </>
          )}
        </div>

        {/* Same styled "Make Conversation" button -> shrinks to "+" when minimized */}
        <button
          type="button"
          className="new-chat-btn"
          onClick={onCreateThread}
          title="Make Conversation"
        >
          {isCollapsed ? '+' : 'Make Conversation +'}
        </button>
      </div>

      {/* Threads List (Hidden when minimized) */}
      {!isCollapsed && (
        <div className="thread-list">
          {threads.map((t) => (
            <ThreadItem
              key={t.id}
              thread={t}
              isActive={t.id === activeId}
              onSelect={onSelectThread}
              onDelete={onDeleteThread}
            />
          ))}
        </div>
      )}

      {/* Bottom Settings Trigger + Extensible Popover Menu */}
      <SettingsMenu isCollapsed={isCollapsed} settingsConfig={settingsConfig} />
    </aside>
  );
}
