import React, { useState, useRef, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { 
  Upload, 
  Play, 
  Trash2, 
  Download, 
  SortAsc, 
  GripVertical, 
  Volume2, 
  Loader2,
  FileAudio,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { motion, Reorder, AnimatePresence } from 'motion/react';

interface AudioFile {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  order: number;
}

type SortMode = 'name' | 'upload';
type OutputFormat = 'mp3' | 'wav' | 'ogg';

export default function AudioMerger() {
  const [files, setFiles] = useState<AudioFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sortMode, setSortMode] = useState<SortMode>('upload');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('mp3');
  const [mergedUrl, setMergedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFFmpegLoaded, setIsFFmpegLoaded] = useState(false);
  
  const ffmpegRef = useRef(new FFmpeg());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadFFmpeg();
  }, []);

  const loadFFmpeg = async () => {
    try {
      const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
      const ffmpeg = ffmpegRef.current;
      
      ffmpeg.on('log', ({ message }) => {
        console.log(message);
      });

      ffmpeg.on('progress', ({ progress }) => {
        setProgress(Math.round(progress * 100));
      });

      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      
      setIsFFmpegLoaded(true);
    } catch (err) {
      console.error('Failed to load FFmpeg:', err);
      setError('无法加载音频转换引擎，请检查网络连接或浏览器支持。');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const fileList = Array.from(e.target.files);
      const newFiles = fileList.map((file: File, index: number) => ({
        id: Math.random().toString(36).substr(2, 9),
        file,
        name: file.name,
        size: file.size,
        type: file.type,
        order: files.length + index,
      }));
      setFiles(prev => [...prev, ...newFiles]);
      setMergedUrl(null);
    }
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
    setMergedUrl(null);
  };

  const sortByFileName = () => {
    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    setFiles(sorted.map((f, i) => ({ ...f, order: i })));
    setSortMode('name');
  };

  const sortByUpload = () => {
    const sorted = [...files].sort((a, b) => a.order - b.order);
    setFiles(sorted);
    setSortMode('upload');
  };

  const mergeAudioFiles = async () => {
    if (files.length < 2) {
      setError('请至少上传两个音频文件进行合并。');
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setError(null);
    const ffmpeg = ffmpegRef.current;

    try {
      // Write files to FFmpeg virtual FS
      const inputFiles: string[] = [];
      for (const f of files) {
        const name = `input_${f.id}_${f.name.replace(/\s+/g, '_')}`;
        await ffmpeg.writeFile(name, await fetchFile(f.file));
        inputFiles.push(name);
      }

      // Generate merging command
      // We use the concat demuxer if all files are same format, but filter_complex is more robust for mixed formats
      // However, filter_complex is slower. Let's try simple concatenation first if they are similar.
      // For a better user experience across formats, filter_complex is safer.
      
      const filterStr = inputFiles.map((_, i) => `[${i}:a]`).join('') + `concat=n=${inputFiles.length}:v=0:a=1[out]`;
      const args = [
        ...inputFiles.flatMap(name => ['-i', name]),
        '-filter_complex', filterStr,
        '-map', '[out]',
        `output.${outputFormat}`
      ];

      await ffmpeg.exec(args);

      const data = await ffmpeg.readFile(`output.${outputFormat}`);
      const blob = new Blob([data], { type: `audio/${outputFormat}` });
      const url = URL.createObjectURL(blob);
      setMergedUrl(url);

      // Cleanup
      for (const name of inputFiles) {
        await ffmpeg.deleteFile(name);
      }
    } catch (err) {
      console.error('Merge failed:', err);
      setError('合并过程出错，请尝试其他文件或格式。');
    } finally {
      setIsProcessing(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="max-w-[1280px] mx-auto p-8 font-sans flex flex-col lg:flex-row gap-12">
      <div className="flex-1 flex flex-col gap-12">
        {/* Header Section */}
        <header className="flex flex-col gap-0 text-left">
          <h1 className="text-7xl md:text-9xl font-black tracking-tighter leading-[0.8] text-neutral-100 uppercase">
            SONIC<br/>MELD
          </h1>
          <div className="flex items-center gap-4 mt-8">
            <p className="text-neutral-500 text-[10px] tracking-widest uppercase font-black">Pro-Grade Multi-Channel Audio Merger</p>
            {!isFFmpegLoaded && !error && (
              <div className="flex items-center gap-2 text-white animate-pulse">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span className="text-[10px] font-black uppercase tracking-widest">Engine Warming...</span>
              </div>
            )}
          </div>
        </header>

        {/* File Queue Section */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-8 border-b border-neutral-800 pb-4">
            <h2 className="text-2xl font-black uppercase tracking-tighter">Queue <span className="text-neutral-600 font-bold ml-2">({files.length.toString().padStart(2, '0')})</span></h2>
            <div className="flex gap-4">
              <button 
                onClick={() => setFiles([])}
                className="px-6 py-2 bg-white text-black text-[10px] font-black uppercase tracking-tighter hover:bg-neutral-200 transition-colors"
              >
                Clear All
              </button>
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="px-6 py-2 bg-neutral-800 text-neutral-400 text-[10px] font-black uppercase tracking-tighter hover:text-white transition-colors"
              >
                Add Files
              </button>
            </div>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-red-500 text-white p-4 font-black uppercase text-[10px] tracking-widest mb-8"
            >
              Error: {error}
            </motion.div>
          )}
          
          <div className="min-h-[300px] overflow-hidden">
            {files.length === 0 ? (
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="h-[300px] border-4 border-dashed border-neutral-800 flex flex-col items-center justify-center grayscale hover:grayscale-0 hover:border-white transition-all cursor-pointer group"
              >
                <Upload className="w-16 h-16 mb-6 text-neutral-800 group-hover:text-white transition-colors" />
                <span className="text-2xl font-black uppercase tracking-tighter text-neutral-800 group-hover:text-white">Drop Assets Here</span>
              </div>
            ) : (
              <Reorder.Group axis="y" values={files} onReorder={setFiles} className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {files.map((file, index) => (
                    <Reorder.Item
                      key={file.id}
                      value={file}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex items-center gap-8 p-6 bg-neutral-900 border border-neutral-800 group active:scale-[0.99] transition-transform cursor-grab active:cursor-grabbing hover:border-neutral-700"
                    >
                      <span className="text-5xl font-black text-neutral-800 group-hover:text-neutral-600 transition-colors w-16 tabular-nums">
                        {(index + 1).toString().padStart(2, '0')}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-lg font-black uppercase tracking-tight truncate leading-none">{file.name}</p>
                        <p className="text-[10px] text-neutral-500 font-mono mt-2 uppercase tracking-widest">
                          {formatSize(file.size)} • {file.type.split('/')[1] || 'AUDIO'}
                        </p>
                      </div>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(file.id);
                        }}
                        className="text-neutral-700 hover:text-white transition-colors p-2"
                      >
                        <Trash2 className="w-6 h-6" />
                      </button>
                    </Reorder.Item>
                  ))}
                </AnimatePresence>
              </Reorder.Group>
            )}
          </div>
        </div>
      </div>

      {/* Right Control Panel */}
      <div className="w-full lg:w-[400px] flex flex-col gap-12 border-l border-neutral-800/50 lg:pl-16 pt-12 lg:pt-0">
        {/* Sorting */}
        <section>
          <h3 className="text-[10px] font-black uppercase tracking-widest text-neutral-600 mb-8">Sequence Order</h3>
          <div className="flex flex-col gap-6">
            <button 
              onClick={sortByFileName}
              className={`flex items-center gap-5 group transition-opacity text-left ${sortMode === 'name' ? 'opacity-100' : 'opacity-30 hover:opacity-60'}`}
            >
              <div className="w-8 h-8 border-2 border-white flex items-center justify-center shrink-0">
                 {sortMode === 'name' && <div className="w-4 h-4 bg-white"></div>}
              </div>
              <span className="text-base font-black uppercase tracking-tighter">Filename Indexing</span>
            </button>
            <button 
              onClick={sortByUpload}
              className={`flex items-center gap-5 group transition-opacity text-left ${sortMode === 'upload' ? 'opacity-100' : 'opacity-30 hover:opacity-60'}`}
            >
              <div className="w-8 h-8 border-2 border-white flex items-center justify-center shrink-0">
                 {sortMode === 'upload' && <div className="w-4 h-4 bg-white"></div>}
              </div>
              <span className="text-base font-black uppercase tracking-tighter">Upload Sequence</span>
            </button>
          </div>
        </section>

        {/* Export Settings */}
        <section>
          <h3 className="text-[10px] font-black uppercase tracking-widest text-neutral-600 mb-8">Master Format</h3>
          <div className="grid grid-cols-2 gap-4">
            {(['mp3', 'wav', 'ogg'] as OutputFormat[]).map((fmt) => (
              <button
                key={fmt}
                onClick={() => setOutputFormat(fmt)}
                className={`p-6 font-black text-sm uppercase tracking-widest transition-all border-4 ${
                  outputFormat === fmt 
                  ? 'bg-white text-black border-white' 
                  : 'bg-neutral-950 text-neutral-700 border-neutral-900 hover:border-neutral-800'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        </section>

        {/* Final Action */}
        <div className="mt-auto space-y-8">
          <AnimatePresence>
            {mergedUrl && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-widest text-green-500">
                  <span>Task Ready</span>
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <audio src={mergedUrl} controls className="w-full h-8 invert opacity-70" />
                <a 
                  href={mergedUrl} 
                  download={`SONIC_MELD_${Date.now()}.${outputFormat}`}
                  className="w-full block text-center py-6 bg-green-500 text-black font-black text-sm uppercase tracking-widest hover:bg-green-400 transition-colors"
                >
                  Download Master
                </a>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-4">
            <button 
              onClick={mergeAudioFiles}
              disabled={isProcessing || files.length < 2 || !isFFmpegLoaded}
              className="w-full py-10 bg-white text-black font-black text-3xl uppercase tracking-tighter hover:bg-neutral-200 transition-all active:scale-95 disabled:opacity-10 relative overflow-hidden group shadow-[0_0_50px_-12px_rgba(255,255,255,0.3)]"
            >
              {isProcessing ? (
                <div className="flex items-center justify-center gap-6">
                  <Loader2 className="w-10 h-10 animate-spin" />
                  <span>{progress}%</span>
                </div>
              ) : (
                <span className="group-hover:scale-105 transition-transform block">Build Master</span>
              )}
              {isProcessing && (
                <div 
                  className="absolute bottom-0 left-0 h-2 bg-black transition-all duration-300" 
                  style={{ width: `${progress}%` }} 
                />
              )}
            </button>
            
            <div className="flex flex-col gap-2 items-center opacity-40">
              <p className="text-[10px] text-center text-neutral-100 font-bold uppercase tracking-widest">
                Engine: FFmpeg.wasm v0.12.6
              </p>
              <p className="text-[10px] text-center text-neutral-400 font-bold uppercase tracking-widest">
                Total Queue: {formatSize(files.reduce((acc, f) => acc + f.size, 0))}
              </p>
            </div>
          </div>
        </div>
      </div>

      <input 
        type="file" 
        multiple 
        accept="audio/*" 
        className="hidden" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
      />
    </div>
  );
}
