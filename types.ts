
export interface Shot {
  id: number;
  description: string; // User-facing Chinese description
  visualPrompt: string; // Model-facing English visual prompt
  duration: string;
}

export interface Character {
  name: string;
  description: string;
  portraitUrl: string;
  sheetUrl: string;
}

export interface VideoTask {
  shotId: number;
  taskId: any;
  status: 'IDLE' | 'PENDING' | 'SUCCESS' | 'FAILED';
  videoUrl?: string;
  progress?: string;
  history: string[]; // List of all generated video URLs for this shot
}

export type Step = 'input' | 'script' | 'character' | 'video';
export type AspectRatio = '16:9' | '9:16';
export type VideoDuration = '10' | '15';

export interface ProjectSettings {
  aspectRatio: AspectRatio;
  duration: VideoDuration;
}

export interface Project {
  id: string;
  name: string;
  originalInput: string;
  script: Shot[];
  character?: Character;
  videoTasks: Record<number, VideoTask>;
  currentStep: Step;
  lastModified: number;
  settings: ProjectSettings;
}

export interface AppState {
  projects: Project[];
  activeProjectId: string | null;
  isGenerating: boolean;
}
