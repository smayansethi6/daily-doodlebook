import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AboutPage from "./pages/AboutPage.tsx";
import DiscussionsPage from "./pages/DiscussionsPage.tsx";
import Index from "./pages/Index.tsx";
import InboxPage from "./pages/InboxPage.tsx";
import LeaderboardPage from "./pages/LeaderboardPage.tsx";
import NotFound from "./pages/NotFound.tsx";
import ProfilePage from "./pages/ProfilePage.tsx";
import ResponsesPage from "./pages/ResponsesPage.tsx";
import ThreadPage from "./pages/ThreadPage.tsx";

const queryClient = new QueryClient();

/** New pages start at the top; a link to one comment scrolls itself. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner position="bottom-center" />
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/discuss" element={<DiscussionsPage />} />
          <Route path="/discuss/:questionId" element={<ThreadPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/u/:slug" element={<ProfilePage />} />
          <Route path="/responses" element={<ResponsesPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/about" element={<AboutPage />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
