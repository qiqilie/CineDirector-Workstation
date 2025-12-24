
import React from 'react';

interface ProjectCardProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const ProjectCard: React.FC<ProjectCardProps> = ({ title, icon, children, action, className = "" }) => {
  return (
    <div className={`bg-neutral-900/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl ${className}`}>
      <div className="px-5 py-3 border-b border-white/5 flex items-center justify-between bg-white/5">
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-medium text-neutral-300 uppercase tracking-wider">{title}</span>
        </div>
        <div className="flex items-center gap-3">
          {action}
          <div className="flex gap-1">
            <div className="w-2 h-2 rounded-full bg-white/10"></div>
            <div className="w-2 h-2 rounded-full bg-white/10"></div>
          </div>
        </div>
      </div>
      <div className="p-6">
        {children}
      </div>
    </div>
  );
};

export default ProjectCard;
