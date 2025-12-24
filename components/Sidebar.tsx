
import React from 'react';
import { Home, FolderOpen, Plus, Settings, PlayCircle } from 'lucide-react';

interface SidebarProps {
  onNewProject: () => void;
  onShowHistory: () => void;
  onOpenSettings: () => void;
  activeProjectId: string | null;
}

const Sidebar: React.FC<SidebarProps> = ({ onNewProject, onShowHistory, onOpenSettings, activeProjectId }) => {
  return (
    <div className="w-16 flex flex-col items-center py-6 bg-neutral-900/50 border-r border-white/5 gap-8 h-full z-50">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-blue-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
        <PlayCircle className="text-white w-6 h-6" />
      </div>
      
      <div className="flex flex-col gap-6 mt-4">
        <button className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors group" title="首页">
          <Home className="w-5 h-5 text-neutral-400 group-hover:text-white" />
        </button>
        <button 
          onClick={onShowHistory}
          className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors group"
          title="项目历史"
        >
          <FolderOpen className="w-5 h-5 text-neutral-400 group-hover:text-white" />
        </button>
        <button 
          onClick={onNewProject}
          className="p-3 rounded-xl bg-purple-600 hover:bg-purple-500 transition-colors shadow-lg shadow-purple-600/20"
          title="新建项目"
        >
          <Plus className="w-5 h-5 text-white" />
        </button>
      </div>

      <div className="mt-auto">
        <button 
          onClick={onOpenSettings}
          className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors group" 
          title="API 设置"
        >
          <Settings className="w-5 h-5 text-neutral-400 group-hover:text-white" />
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
