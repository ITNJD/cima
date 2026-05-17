import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Music, Volume2, VolumeX, Play, Pause, Upload, Link } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsAdmin } from "@/hooks/useUserRole";
import { useContent, useUpdateContent, useCreateContent } from "@/hooks/useSiteContent";
import { supabase } from "@/integrations/supabase/client";

const BackgroundMusic = () => {
  const savedMusicUrl = useContent("music_url", "");
  const updateContent = useUpdateContent();
  const createContent = useCreateContent();
  const { isAdmin } = useIsAdmin();

  const [isPlaying, setIsPlaying] = useState(false);
  const volumeRef = useRef(30);
  const isMutedRef = useRef(false);
  const [volume, setVolume] = useState(30);
  const [isMuted, setIsMuted] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);
  const [audioName, setAudioName] = useState("لم يتم اختيار ملف");
  const [urlInput, setUrlInput] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  // Create audio element from URL (used only when savedMusicUrl changes)
  useEffect(() => {
    stopAudio();

    if (!savedMusicUrl) {
      setHasAudio(false);
      setAudioName("لم يتم اختيار ملف");
      return;
    }

    const audio = new Audio(savedMusicUrl);
    audio.loop = true;
    audio.volume = isMutedRef.current ? 0 : volumeRef.current / 100;

    audio.onerror = () => {
      setHasAudio(false);
      setAudioName("تعذر تحميل الصوت");
    };

    audio.oncanplaythrough = () => {
      setHasAudio(true);
      setAudioName("موسيقى خلفية");
      // Attempt autoplay (browser may block until user interaction)
      audio.play().then(() => setIsPlaying(true)).catch(() => {
        const handler = () => {
          audio.play().then(() => setIsPlaying(true)).catch(() => {});
          document.removeEventListener("click", handler, true);
        };
        document.addEventListener("click", handler, true);
      });
    };

    audioRef.current = audio;

    return () => {
      audio.pause();
      if (audioRef.current === audio) audioRef.current = null;
    };
  }, [savedMusicUrl, stopAudio]);

  // Sync refs on every render
  volumeRef.current = volume;
  isMutedRef.current = isMuted;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume / 100;
    }
  }, [volume, isMuted]);

  const saveMusicUrl = async (url: string) => {
    if (savedMusicUrl) {
      await updateContent.mutateAsync({ key: "music_url", value: url });
    } else {
      await createContent.mutateAsync({ key: "music_url", value: url, description: "رابط الموسيقى الخلفية" });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("audio/")) {
      toast.error("يرجى اختيار ملف صوتي");
      return;
    }

    const fileName = `audio/${Date.now()}-${file.name}`;
    const { error: uploadError } = await supabase.storage
      .from("media")
      .upload(fileName, file, { contentType: file.type, upsert: true });

    if (uploadError) {
      toast.error("فشل رفع الملف الصوتي");
      console.error(uploadError);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from("media")
      .getPublicUrl(fileName);

    setIsPlaying(false);
    setAudioName(file.name);

    // Wait for URL to be saved before useEffect recreates the audio
    await saveMusicUrl(publicUrl);
  };

  const handleUrlSubmit = async () => {
    if (!urlInput.trim()) {
      toast.error("يرجى إدخال رابط صوتي");
      return;
    }

    // Test the URL before saving
    const testAudio = new Audio(urlInput);
    const canPlay = await new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => resolve(false), 10000);
      testAudio.oncanplaythrough = () => {
        clearTimeout(timeout);
        resolve(true);
      };
      testAudio.onerror = () => {
        clearTimeout(timeout);
        resolve(false);
      };
      testAudio.load();
    });

    if (!canPlay) {
      toast.error("فشل تحميل الرابط الصوتي - رابط غير صالح");
      return;
    }

    setIsPlaying(false);
    setAudioName("رابط صوتي");
    await saveMusicUrl(urlInput);
    setUrlInput("");
  };

  const togglePlay = async () => {
    if (!audioRef.current) {
      toast.error("يرجى اختيار ملف صوتي أولاً");
      return;
    }

    try {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        await audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    } catch (error) {
      console.error("Error playing audio:", error);
      toast.error("حدث خطأ أثناء تشغيل الصوت");
    }
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (value: number[]) => {
    setVolume(value[0]);
    if (value[0] > 0 && isMuted) {
      setIsMuted(false);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={`fixed bottom-24 left-4 z-50 rounded-full bg-primary/90 hover:bg-primary text-primary-foreground shadow-lg ${
            isPlaying ? "animate-pulse" : ""
          }`}
        >
          <Music className="h-5 w-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" side="top" align="start" dir="rtl">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Music className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold">موسيقى خلفية</span>
            </div>
          </div>

          {isAdmin && (
            <Tabs defaultValue="file" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="file" className="text-xs">
                  <Upload className="h-3 w-3 ml-1" />
                  رفع ملف
                </TabsTrigger>
                <TabsTrigger value="url" className="text-xs">
                  <Link className="h-3 w-3 ml-1" />
                  رابط
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="file" className="space-y-2 mt-3">
                <Input
                  ref={fileInputRef}
                  id="audioFile"
                  type="file"
                  accept="audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full"
                >
                  <Upload className="h-4 w-4 ml-2" />
                  اختر ملف صوتي
                </Button>
              </TabsContent>
              
              <TabsContent value="url" className="space-y-2 mt-3">
                <div className="flex gap-2">
                  <Input
                    placeholder="أدخل رابط MP3..."
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    className="flex-1 text-sm"
                    dir="ltr"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUrlSubmit}
                  >
                    تحميل
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          )}

          <p className="text-xs text-muted-foreground truncate text-center">{audioName}</p>

          <div className="flex items-center justify-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={toggleMute}
              className="h-10 w-10"
              disabled={!hasAudio}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-5 w-5" />
              ) : (
                <Volume2 className="h-5 w-5" />
              )}
            </Button>

            <Button
              variant="default"
              size="icon"
              onClick={togglePlay}
              className="h-12 w-12 rounded-full"
              disabled={!hasAudio}
            >
              {isPlaying ? (
                <Pause className="h-6 w-6" />
              ) : (
                <Play className="h-6 w-6 mr-0.5" />
              )}
            </Button>

            <div className="w-10 h-10" />
          </div>

          <div className="flex items-center gap-3">
            <VolumeX className="h-4 w-4 text-muted-foreground" />
            <Slider
              value={[volume]}
              onValueChange={handleVolumeChange}
              max={100}
              step={1}
              className="flex-1"
              disabled={!hasAudio}
            />
            <Volume2 className="h-4 w-4 text-muted-foreground" />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default BackgroundMusic;
