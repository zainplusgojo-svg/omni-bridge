import {
  Columns2,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppSection, WorkspaceSession } from '../lib/types';

interface SidebarProps {
  isOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleDesktop: () => void;
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  canvasCount: number;
}

export function Sidebar({
  isOpen,
  mobileOpen,
  onCloseMobile,
  onToggleDesktop,
  activeSection,
  onSelectSection,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  canvasCount,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-slate-50 border-r border-slate-200 w-[264px]">
      <div className="p-3 flex items-center justify-between gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            onNewSession();
            onSelectSection('workspace');
            onCloseMobile();
          }}
          className="flex-1 inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>New Session</span>
        </button>

        <button
          type="button"
          onClick={onToggleDesktop}
          aria-label="Collapse sidebar"
          className="hidden lg:inline-flex p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors"
        >
          <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        <p className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          Recent Sessions
        </p>

        {sessions.map((session) => {
          const isActive = session.id === activeSessionId;

          return (
            <div
              key={session.id}
              className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                isActive
                  ? 'bg-slate-200/80 text-slate-900 font-medium'
                  : 'text-slate-700 hover:bg-slate-200/50'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectSession(session.id);
                  onCloseMobile();
                }}
                className="flex-1 flex items-center gap-2 min-w-0 text-left"
              >
                <MessageSquare
                  className="w-3.5 h-3.5 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{session.title}</span>
              </button>

              {sessions.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteSession(session.id)}
                  aria-label={`Delete session ${session.title}`}
                  className="p-1 text-slate-400 hover:text-red-600 rounded opacity-80 hover:opacity-100 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-slate-200 space-y-1">
        <p className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          Workspace View
        </p>

        <button
          type="button"
          onClick={() => {
            onSelectSection('workspace');
            onCloseMobile();
          }}
          className={`w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors ${
            activeSection === 'workspace'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-200/60'
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Chat Workspace</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectSection('split');
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors ${
            activeSection === 'split'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-200/60'
          }`}
        >
          <span className="flex items-center gap-2">
            <Columns2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Split Page A | B</span>
          </span>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {canvasCount}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {isOpen && (
        <aside
          aria-label="Workspace sidebar"
          className="hidden lg:block shrink-0 h-screen sticky top-0"
        >
          {navContent}
        </aside>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile workspace sidebar"
            className="relative z-10 h-full shadow-xl"
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
