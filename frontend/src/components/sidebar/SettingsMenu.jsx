import React, { useState, useRef, useEffect } from 'react';

export default function SettingsMenu({ isCollapsed, settingsConfig, user }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  // Close popover when clicking anywhere outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div className="sidebar-footer" ref={menuRef}>
      {/* Floating Settings Popover */}
      {isOpen && (
        <div className={`settings-popover ${isCollapsed ? 'collapsed-pos' : ''}`}>
          {/* Top User Profile Section */}
          <div className="settings-profile-header">
            <img
              src={user?.picture || 'frontend\public\defaultAvatar.png'}
              alt={user?.name || 'Profile'}
              className="settings-profile-avatar"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = 'frontend\public\defaultAvatar.png';
              }}
            />
            <div className="settings-profile-info">
              <span className="settings-profile-name">
                {user?.name || 'User'}
              </span>
              <span className="settings-profile-email">
                {user?.email || ''}
              </span>
            </div>
          </div>
          <div className="settings-divider" />
          {settingsConfig.map((item) => {
            if (item.type === 'toggle') {
              return (
                <label key={item.id} className="settings-menu-item">
                  <span className="settings-item-label">{item.label}</span>
                  <input
                    type="checkbox"
                    className="mcp-checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onChange(e.target.checked)}
                  />
                  <span className="mcp-slider" />
                </label>
              );
            }

            if (item.type === 'action') {
              return (
                <React.Fragment key={item.id}>
                  {item.danger && <div className="settings-divider" />}
                  <button
                    type="button"
                    className={`settings-menu-item settings-action-btn ${
                      item.danger ? 'settings-danger-btn' : ''
                    }`}
                    onClick={() => {
                      item.onClick?.();
                      setIsOpen(false);
                    }}
                  >
                    <span className="settings-item-label">{item.label}</span>
                    {item.id === 'sign-out' && (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                    )}
                  </button>
                </React.Fragment>
              );
            }

            return null;
          })}
        </div>
      )}

      {/* Bottom Settings Trigger Button (Gemini-style) */}
      <button
        type="button"
        className={`settings-trigger-btn ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        title="Settings"
        aria-label="Settings"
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
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
        {!isCollapsed && <span>Settings</span>}
      </button>
    </div>
  );
}
