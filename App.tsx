
import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import ProjectCard from './components/ProjectCard';
import { 
  FileText, 
  User as UserIcon, 
  Film, 
  Send, 
  Loader2, 
  RefreshCw, 
  Download, 
  Maximize2,
  Share2,
  Edit2,
  Trash2,
  Plus,
  CheckCircle2,
  ChevronRight,
  History as HistoryIcon,
  X,
  Monitor,
  Clock,
  Key,
  AlertCircle,
  Settings as SettingsIcon
} from 'lucide-react';
import { generateScript, generateCharacterImages } from './services/geminiService';
import { submitVideoTask, pollVideoStatus } from './services/videoService';
import { Project, Shot, VideoTask, Step, AspectRatio, VideoDuration } from './types';

const STORAGE_KEY = 'oii_cine_director_projects_v3';
const API_KEY_STORAGE = 'oii_director_api_key';

const App: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [tempApiKey, setTempApiKey] = useState("");
  
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [duration, setDuration] = useState<VideoDuration>('10');

  // Initialization
  useEffect(() => {
    const savedKey = localStorage.getItem(API_KEY_STORAGE);
    if (savedKey) {
      setApiKey(savedKey);
      setTempApiKey(savedKey);
    } else {
      setShowSettingsModal(true);
    }

    const savedProjects = localStorage.getItem(STORAGE_KEY);
    if (savedProjects) {
      try {
        const parsed = JSON.parse(savedProjects);
        setProjects(parsed);
        if (parsed.length > 0) setActiveProjectId(parsed[0].id);
      } catch (e) {
        console.error("Failed to load projects", e);
      }
    }
  }, []);

  // Save projects
  useEffect(() => {
    if (projects.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    }
  }, [projects]);

  const activeProject = useMemo(() => 
    projects.find(p => p.id === activeProjectId) || null
  , [projects, activeProjectId]);

  useEffect(() => {
    if (activeProject?.settings) {
      setAspectRatio(activeProject.settings.aspectRatio);
      setDuration(activeProject.settings.duration);
    }
  }, [activeProjectId]);

  const updateActiveProject = (updates: Partial<Project>) => {
    if (!activeProjectId) return;
    setProjects(prev => prev.map(p => 
      p.id === activeProjectId ? { ...p, ...updates, lastModified: Date.now() } : p
    ));
  };

  const handleSaveSettings = () => {
    setApiKey(tempApiKey);
    localStorage.setItem(API_KEY_STORAGE, tempApiKey);
    setShowSettingsModal(false);
  };

  const createNewProject = () => {
    if (!apiKey) {
      setShowSettingsModal(true);
      return;
    }
    const newId = crypto.randomUUID();
    const newProject: Project = {
      id: newId,
      name: "新影片项目",
      originalInput: "",
      script: [],
      videoTasks: {},
      currentStep: 'input',
      lastModified: Date.now(),
      settings: { aspectRatio, duration }
    };
    setProjects(prev => [newProject, ...prev]);
    setActiveProjectId(newId);
    setPrompt("");
    setShowHistoryModal(false);
  };

  const handleInitialGenerate = async () => {
    if (!apiKey) {
      setShowSettingsModal(true);
      return;
    }
    const inputToUse = prompt.trim() || activeProject?.originalInput;
    if (!inputToUse || isGenerating) return;
    setIsGenerating(true);
    
    let targetId = activeProjectId;
    if (!targetId) {
      const newId = crypto.randomUUID();
      const newProject: Project = {
        id: newId,
        name: inputToUse.slice(0, 20),
        originalInput: inputToUse,
        script: [],
        videoTasks: {},
        currentStep: 'input',
        lastModified: Date.now(),
        settings: { aspectRatio, duration }
      };
      setProjects(prev => [newProject, ...prev]);
      setActiveProjectId(newId);
      targetId = newId;
    } else {
      updateActiveProject({ originalInput: inputToUse });
    }

    try {
      const { script, characterDesc } = await generateScript(inputToUse, apiKey);
      setProjects(prev => prev.map(p => 
        p.id === targetId ? { 
          ...p, 
          script, 
          currentStep: 'script',
          character: { name: "主要角色", description: characterDesc, portraitUrl: "", sheetUrl: "" }
        } : p
      ));
    } catch (error) {
      console.error("Script generation failed", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmScript = async () => {
    if (!activeProject || isGenerating || !apiKey) return;
    setIsGenerating(true);
    try {
      const characterImgs = await generateCharacterImages(activeProject.character?.description || "", apiKey);
      updateActiveProject({
        character: {
          ...activeProject.character!,
          portraitUrl: characterImgs.portrait,
          sheetUrl: characterImgs.sheet
        },
        currentStep: 'character'
      });
    } catch (error) {
      console.error("Character generation failed", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmCharacter = () => {
    if (!activeProject) return;
    const initialTasks: Record<number, VideoTask> = {};
    activeProject.script.forEach(shot => {
      initialTasks[shot.id] = {
        shotId: shot.id,
        taskId: null,
        status: 'IDLE',
        history: []
      };
    });
    updateActiveProject({ videoTasks: initialTasks, currentStep: 'video' });
    activeProject.script.forEach(shot => startShotVideoGeneration(shot.id));
  };

  const startShotVideoGeneration = async (shotId: number) => {
    if (!activeProject || !apiKey) return;
    const shot = activeProject.script.find(s => s.id === shotId);
    if (!shot) return;

    try {
      setProjects(prev => prev.map(p => p.id === activeProjectId ? {
        ...p,
        videoTasks: {
          ...p.videoTasks,
          [shotId]: { ...p.videoTasks[shotId], status: 'PENDING', progress: '0%' }
        }
      } : p));

      const characterContext = activeProject.character?.description 
        ? `. Consistency: Character is ${activeProject.character.description}` 
        : "";
      const enhancedPrompt = `${shot.visualPrompt}${characterContext}`;

      const taskId = await submitVideoTask(enhancedPrompt, apiKey, activeProject.settings.aspectRatio, activeProject.settings.duration);
      
      setProjects(prev => prev.map(p => p.id === activeProjectId ? {
        ...p,
        videoTasks: { ...p.videoTasks, [shotId]: { ...p.videoTasks[shotId], taskId } }
      } : p));

      let finished = false;
      while (!finished) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        const statusData = await pollVideoStatus(taskId, apiKey);
        
        setProjects(prev => prev.map(p => p.id === activeProjectId ? {
          ...p,
          videoTasks: {
            ...p.videoTasks,
            [shotId]: { ...p.videoTasks[shotId], progress: statusData.progress || '0%' }
          }
        } : p));

        if (statusData.status === 'SUCCESS') {
          const videoUrl = statusData.data.output;
          setProjects(prev => prev.map(p => {
            if (p.id !== activeProjectId) return p;
            const currentTask = p.videoTasks[shotId];
            const newHistory = currentTask.history.includes(videoUrl) ? currentTask.history : [videoUrl, ...currentTask.history];
            return {
              ...p,
              videoTasks: {
                ...p.videoTasks,
                [shotId]: { ...currentTask, status: 'SUCCESS', videoUrl, history: newHistory, progress: '100%' }
              }
            };
          }));
          finished = true;
        } else if (statusData.status === 'FAILURE' || statusData.status === 'FAILED') {
          const reason = statusData.fail_reason || "生成任务失败";
          setProjects(prev => prev.map(p => p.id === activeProjectId ? {
            ...p,
            videoTasks: { ...p.videoTasks, [shotId]: { ...p.videoTasks[shotId], status: 'FAILED', progress: reason } }
          } : p));
          finished = true;
        }
      }
    } catch (error) {
      setProjects(prev => prev.map(p => p.id === activeProjectId ? {
        ...p,
        videoTasks: { ...p.videoTasks, [shotId]: { ...p.videoTasks[shotId], status: 'FAILED', progress: '网络错误' } }
      } : p));
    }
  };

  const handleEditScriptItem = (id: number, field: 'description' | 'visualPrompt', text: string) => {
    if (!activeProject) return;
    const newScript = activeProject.script.map(s => s.id === id ? { ...s, [field]: text } : s);
    updateActiveProject({ script: newScript });
  };

  const handleEditCharacterDesc = (description: string) => {
    if (!activeProject || !activeProject.character) return;
    updateActiveProject({ character: { ...activeProject.character, description } });
  };

  const handleRestoreVersion = (shotId: number, url: string) => {
    if (!activeProject) return;
    updateActiveProject({
      videoTasks: {
        ...activeProject.videoTasks,
        [shotId]: { ...activeProject.videoTasks[shotId], videoUrl: url }
      }
    });
  };

  const handleDownloadVideo = async (url: string, shotId: number, index: number) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${shotId}_${index + 1}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (e) {
      window.open(url, '_blank');
    }
  };

  return (
    <div className="flex h-screen bg-neutral-950 text-neutral-100 overflow-hidden relative">
      <Sidebar 
        onNewProject={createNewProject} 
        onShowHistory={() => setShowHistoryModal(true)} 
        onOpenSettings={() => setShowSettingsModal(true)}
        activeProjectId={activeProjectId}
      />
      
      <div className="absolute inset-0 dot-grid pointer-events-none opacity-20"></div>

      <main className="flex-1 overflow-auto custom-scrollbar p-8 z-10 relative">
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-semibold tracking-tight text-white flex items-center gap-2">
              <Film className="w-5 h-5 text-purple-500" />
              {activeProject?.name || "CineDirector 工作台"}
            </h1>
            <div className="flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/5">
              <span className={`w-2 h-2 rounded-full ${isGenerating ? 'bg-yellow-500 animate-pulse' : 'bg-green-500'}`}></span>
              <span className="text-xs text-neutral-400 font-medium">{isGenerating ? '生成中...' : '在线'}</span>
            </div>
          </div>
          <div className="flex gap-3">
             {!apiKey && (
               <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/20 text-red-400 text-xs border border-red-500/30">
                 <AlertCircle className="w-3.5 h-3.5" /> 请先配置 API Key
               </div>
             )}
             <button className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-sm font-medium">
              <Share2 className="w-4 h-4" /> 导出项目
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start pb-40">
          {/* Script Section */}
          <div className="space-y-6">
            <ProjectCard 
              title="1. 编剧 (Scriptwriter)" 
              icon={<FileText className="w-4 h-4 text-purple-400" />}
              action={activeProject?.script.length > 0 && (
                <button 
                  onClick={handleInitialGenerate}
                  disabled={isGenerating}
                  className="p-1.5 hover:bg-white/10 rounded-lg transition-colors group"
                  title="重新生成剧本"
                >
                  <RefreshCw className={`w-4 h-4 text-neutral-400 group-hover:text-purple-400 ${isGenerating ? 'animate-spin' : ''}`} />
                </button>
              )}
            >
              {!activeProject?.script.length ? (
                <div className="py-20 flex flex-col items-center text-center opacity-40">
                  <FileText className="w-12 h-12 mb-4" />
                  <p className="italic">请输入内容并点击右下方发送开始生成剧本...</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {activeProject.script.map(shot => (
                    <div key={shot.id} className="group relative bg-white/5 p-4 rounded-xl border border-white/5 hover:border-purple-500/30 transition-all">
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-[10px] text-purple-400 font-mono tracking-widest uppercase">分镜 {shot.id}</span>
                        <Edit2 className="w-3 h-3 text-neutral-600" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] text-neutral-500 block">中文描述</label>
                        <textarea 
                          value={shot.description}
                          onChange={(e) => handleEditScriptItem(shot.id, 'description', e.target.value)}
                          className="w-full bg-neutral-900/50 p-2 rounded-lg border border-white/5 text-sm text-neutral-200 resize-none h-16 custom-scrollbar"
                        />
                        <label className="text-[10px] text-neutral-500 block">AI 视频提示词 (参考)</label>
                        <textarea 
                          value={shot.visualPrompt}
                          onChange={(e) => handleEditScriptItem(shot.id, 'visualPrompt', e.target.value)}
                          className="w-full bg-neutral-900/50 p-2 rounded-lg border border-white/5 text-xs text-neutral-400 font-mono resize-none h-16 custom-scrollbar"
                        />
                      </div>
                    </div>
                  ))}
                  {activeProject.currentStep === 'script' && (
                    <button 
                      onClick={handleConfirmScript}
                      disabled={isGenerating}
                      className="w-full mt-4 py-3 bg-purple-600 hover:bg-purple-500 rounded-xl flex items-center justify-center gap-2 font-semibold transition-all shadow-lg shadow-purple-600/20"
                    >
                      {isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : <ChevronRight className="w-5 h-5" />}
                      确认分镜并设计角色
                    </button>
                  )}
                </div>
              )}
            </ProjectCard>
          </div>

          {/* Right Section: Character & Storyboard */}
          <div className="space-y-8">
            <ProjectCard 
              title="2. 角色设计师 (Character Designer)" 
              icon={<UserIcon className="w-4 h-4 text-blue-400" />}
              action={activeProject?.character?.portraitUrl && (
                <button 
                  onClick={handleConfirmScript}
                  disabled={isGenerating}
                  className="p-1.5 hover:bg-white/10 rounded-lg transition-colors group"
                  title="重新生成角色图片"
                >
                  <RefreshCw className={`w-4 h-4 text-neutral-400 group-hover:text-blue-400 ${isGenerating ? 'animate-spin' : ''}`} />
                </button>
              )}
            >
              {!activeProject?.character?.portraitUrl && activeProject?.currentStep !== 'character' && activeProject?.currentStep !== 'video' ? (
                <div className="h-[200px] flex items-center justify-center text-neutral-600 italic">请先完成剧本生成...</div>
              ) : (
                <div className="space-y-4">
                  <div className="bg-white/5 p-4 rounded-xl border border-white/5">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-semibold text-neutral-400">角色细节描述</span>
                    </div>
                    <textarea 
                      value={activeProject.character?.description}
                      onChange={(e) => handleEditCharacterDesc(e.target.value)}
                      className="w-full bg-transparent border-none focus:ring-0 text-xs text-neutral-300 resize-none h-16 custom-scrollbar"
                    />
                  </div>
                  {activeProject.character?.portraitUrl && (
                    <div className="grid grid-cols-12 gap-3 h-[200px]">
                      <div 
                        className="col-span-4 rounded-xl overflow-hidden border border-white/5 relative group cursor-pointer"
                        onClick={() => setZoomedImage(activeProject.character?.portraitUrl || null)}
                      >
                        <img src={activeProject.character.portraitUrl} className="w-full h-full object-cover" alt="Portrait" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"><Maximize2 className="w-5 h-5" /></div>
                      </div>
                      <div 
                        className="col-span-8 rounded-xl overflow-hidden border border-white/5 relative group cursor-pointer"
                        onClick={() => setZoomedImage(activeProject.character?.sheetUrl || null)}
                      >
                        <img src={activeProject.character.sheetUrl} className="w-full h-full object-cover" alt="Sheet" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"><Maximize2 className="w-5 h-5" /></div>
                      </div>
                    </div>
                  )}
                  {activeProject.currentStep === 'character' && (
                    <button 
                      onClick={handleConfirmCharacter}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-500 rounded-xl flex items-center justify-center gap-2 font-semibold transition-all shadow-lg shadow-blue-600/20"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      确认角色并生成分镜视频
                    </button>
                  )}
                </div>
              )}
            </ProjectCard>

            <ProjectCard title="3. 分镜师 (Storyboard Artist)" icon={<Film className="w-4 h-4 text-pink-400" />}>
              <div className="grid grid-cols-3 gap-3">
                {activeProject?.currentStep === 'video' ? (
                  activeProject.script.map(shot => {
                    const task = activeProject.videoTasks[shot.id];
                    return (
                      <div key={shot.id} className="bg-white/5 rounded-xl border border-white/5 overflow-hidden group flex flex-col">
                        <div className="aspect-video bg-neutral-900 relative flex items-center justify-center overflow-hidden">
                          {task?.status === 'SUCCESS' && task.videoUrl ? (
                            <video 
                              src={task.videoUrl} 
                              className="w-full h-full object-cover" 
                              loop 
                              muted 
                              playsInline
                              onMouseEnter={async (e) => {
                                try {
                                  const playPromise = e.currentTarget.play();
                                  if (playPromise !== undefined) await playPromise;
                                } catch (error) {}
                              }} 
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2 px-2 text-center">
                              {task?.status === 'PENDING' ? (
                                <>
                                  <Loader2 className="w-5 h-5 animate-spin text-purple-500" />
                                  <span className="text-[10px] font-mono text-purple-400 animate-pulse">{task.progress || '0%'}</span>
                                </>
                              ) : task?.status === 'FAILED' ? (
                                <>
                                  <AlertCircle className="w-5 h-5 text-red-500" />
                                  <span className="text-[9px] text-red-400 leading-tight">{task.progress}</span>
                                </>
                              ) : <Film className="w-5 h-5 text-neutral-700" />}
                              <span className="text-[10px] text-neutral-500 uppercase font-mono">分镜 {shot.id}</span>
                            </div>
                          )}
                          <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-20">
                            <button 
                              onClick={() => startShotVideoGeneration(shot.id)} 
                              className="p-1 bg-black/60 rounded-md hover:bg-purple-600 text-white"
                              title="重新生成"
                            >
                              <RefreshCw className="w-3 h-3" />
                            </button>
                            {task?.videoUrl && (
                              <button 
                                onClick={() => handleDownloadVideo(task.videoUrl!, shot.id, task.history.indexOf(task.videoUrl!))} 
                                className="p-1 bg-black/60 rounded-md hover:bg-green-600 text-white"
                                title="保存视频"
                              >
                                <Download className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          {task?.history && task.history.length > 0 && (
                            <div className="absolute bottom-1 left-1 flex gap-1">
                              {task.history.map((url, idx) => (
                                <button
                                  key={idx}
                                  onClick={() => handleRestoreVersion(shot.id, url)}
                                  className={`w-4 h-4 rounded-full border text-[8px] flex items-center justify-center transition-colors ${
                                    task.videoUrl === url 
                                      ? 'bg-purple-600 border-purple-400 text-white' 
                                      : 'bg-black/40 border-white/20 text-neutral-400 hover:border-white'
                                  }`}
                                >
                                  {idx + 1}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="p-1.5 text-[9px] text-neutral-400 line-clamp-2 leading-tight min-h-[32px]">
                          {shot.description}
                        </div>
                      </div>
                    )
                  })
                ) : (
                  Array.from({length: 9}).map((_, i) => (
                    <div key={i} className="aspect-video bg-white/5 rounded-xl border border-white/5 flex items-center justify-center opacity-20"><Film className="w-5 h-5" /></div>
                  ))
                )}
              </div>
            </ProjectCard>
          </div>
        </div>

        {/* Input Bar */}
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-full max-w-5xl px-4 z-50">
          <div className="bg-neutral-900/90 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl p-4 flex flex-col gap-4">
            <div className="flex items-center gap-6 px-2 text-xs text-neutral-400 border-b border-white/5 pb-3">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5"><Monitor className="w-3.5 h-3.5" /> 比例:</span>
                <div className="flex bg-white/5 rounded-lg p-0.5">
                  <button onClick={() => setAspectRatio('16:9')} className={`px-3 py-1 rounded-md transition-all ${aspectRatio === '16:9' ? 'bg-purple-600 text-white' : 'hover:text-white'}`}>16:9</button>
                  <button onClick={() => setAspectRatio('9:16')} className={`px-3 py-1 rounded-md transition-all ${aspectRatio === '9:16' ? 'bg-purple-600 text-white' : 'hover:text-white'}`}>9:16</button>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> 时长:</span>
                <div className="flex bg-white/5 rounded-lg p-0.5">
                  <button onClick={() => setDuration('10')} className={`px-3 py-1 rounded-md transition-all ${duration === '10' ? 'bg-purple-600 text-white' : 'hover:text-white'}`}>10s</button>
                  <button onClick={() => setDuration('15')} className={`px-3 py-1 rounded-md transition-all ${duration === '15' ? 'bg-purple-600 text-white' : 'hover:text-white'}`}>15s</button>
                </div>
              </div>
            </div>
            <div className="flex gap-4 items-center">
              <button onClick={createNewProject} className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 transition-colors"><Plus className="w-5.5 h-5.5" /></button>
              <div className="flex-1">
                <textarea 
                  value={prompt} 
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="请输入您的故事构思..."
                  className="w-full bg-transparent border-none focus:ring-0 text-sm text-neutral-200 resize-none py-2 min-h-[40px] max-h-24 custom-scrollbar"
                />
              </div>
              <button onClick={handleInitialGenerate} disabled={isGenerating || !prompt} className="p-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 transition-all shadow-lg shadow-purple-600/20"><Send className="w-6 h-6" /></button>
            </div>
          </div>
        </div>
      </main>

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-6 bg-black/80 backdrop-blur-xl">
          <div className="bg-neutral-900 border border-white/10 rounded-3xl w-full max-w-md shadow-2xl flex flex-col p-8">
            <div className="flex items-center gap-3 mb-6">
              <SettingsIcon className="w-6 h-6 text-purple-400" />
              <h2 className="text-xl font-bold">API 配置</h2>
            </div>
            <p className="text-sm text-neutral-400 mb-6">请输入您的 API Key 以启用视频生成功能。</p>
            <div className="relative mb-8">
              <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input 
                type="password"
                value={tempApiKey}
                onChange={(e) => setTempApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm focus:border-purple-500/50 outline-none transition-all"
              />
            </div>
            <div className="flex gap-4">
              <button onClick={() => setShowSettingsModal(false)} className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-sm font-medium">取消</button>
              <button onClick={handleSaveSettings} className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 transition-colors text-sm font-bold shadow-lg shadow-purple-600/20">保存设置</button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md">
          <div className="bg-neutral-900 border border-white/10 rounded-3xl w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/5">
              <div className="flex items-center gap-3">
                <HistoryIcon className="w-5 h-5 text-purple-400" />
                <h2 className="text-lg font-bold">历史存档</h2>
              </div>
              <button onClick={() => setShowHistoryModal(false)} className="p-2 hover:bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-auto custom-scrollbar p-6 space-y-4">
              {projects.length === 0 ? <div className="py-20 text-center text-neutral-500">暂无项目</div> : 
                projects.sort((a,b) => b.lastModified - a.lastModified).map(project => (
                  <div key={project.id} onClick={() => { setActiveProjectId(project.id); setShowHistoryModal(false); }} className={`p-4 rounded-2xl border cursor-pointer group flex items-center justify-between ${activeProjectId === project.id ? 'bg-purple-600/20 border-purple-500/50' : 'bg-white/5 border-white/5 hover:border-white/10'}`}>
                    <div className="flex-1 pr-4">
                      <h3 className="font-semibold text-white group-hover:text-purple-400 transition-colors truncate">{project.name}</h3>
                      <p className="text-[10px] text-neutral-500 mt-1">{new Date(project.lastModified).toLocaleString()}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-600 group-hover:translate-x-1" />
                  </div>
                ))
              }
            </div>
          </div>
        </div>
      )}

      {/* Image Enlargement Modal */}
      {zoomedImage && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl animate-in fade-in zoom-in duration-300">
          <button onClick={() => setZoomedImage(null)} className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 rounded-full group">
            <X className="w-8 h-8 text-white group-hover:rotate-90 transition-transform" />
          </button>
          <img src={zoomedImage} className="max-w-full max-h-full rounded-2xl shadow-2xl border border-white/10 object-contain" alt="Enlarged" />
        </div>
      )}
    </div>
  );
};

export default App;
