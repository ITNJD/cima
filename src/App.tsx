import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Movies from "./pages/Movies";
import Artists from "./pages/Artists";
import Years from "./pages/Years";
import MovieDetail from "./pages/MovieDetail";
import ArtistDetail from "./pages/ArtistDetail";
import Auth from "./pages/Auth";
import Admin from "./pages/Admin";
import SubscriptionPage from "./pages/SubscriptionPage";
import NotFound from "./pages/NotFound";
import VoiceAssistant from "./components/VoiceAssistant";
import BackgroundMusic from "./components/BackgroundMusic";
import { useSeo } from "./hooks/useSeo";

const SeoUpdater = () => {
  useSeo();
  return null;
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <SeoUpdater />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/movies" element={<Movies />} />
          <Route path="/artists" element={<Artists />} />
          <Route path="/years" element={<Years />} />
          <Route path="/movie/:id" element={<MovieDetail />} />
          <Route path="/artist/:id" element={<ArtistDetail />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/subscribe" element={<SubscriptionPage />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <VoiceAssistant />
        <BackgroundMusic />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
