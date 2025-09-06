import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import Sidebar from "@/components/sidebar";
import StatsGrid from "@/components/stats-grid";
import VerificationPanel from "@/components/verification-panel";
import RoleDistribution from "@/components/role-distribution";
import RecentActivity from "@/components/recent-activity";
import CommandCenter from "@/components/command-center";

interface BotStatus {
  online: boolean;
  guilds: number;
  uptime: number;
  user: {
    id: string;
    username: string;
    discriminator: string;
  } | null;
}

export default function Dashboard() {
  const { toast } = useToast();
  
  const { data: botStatus } = useQuery<BotStatus>({
    queryKey: ["/api/bot/status"],
    refetchInterval: 30000
  });

  const handleRefreshCache = async () => {
    try {
      await apiRequest("POST", "/api/commands/execute", {
        command: "refresh_cache"
      });
      
      toast({
        title: "Cache Refreshed",
        description: "Sleeper data cache has been updated",
      });
      
      // Invalidate all dashboard queries
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/cache"] });
      
    } catch (error) {
      toast({
        title: "Refresh Failed",
        description: "Failed to refresh cache",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="flex h-screen bg-discord-bg text-discord-text font-discord" data-testid="dashboard">
      <Sidebar />
      
      <main className="flex-1 overflow-auto">
        <header className="bg-discord-surface border-b border-discord-border p-6" data-testid="dashboard-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-discord-text" data-testid="dashboard-title">Bot Dashboard</h2>
              <p className="text-discord-text-muted mt-1" data-testid="dashboard-subtitle">
                Manage verification and role assignments for StatChasers community
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className={`flex items-center space-x-2 ${botStatus?.online ? 'text-discord-success' : 'text-discord-error'}`} data-testid="bot-status">
                <div className={`w-3 h-3 rounded-full ${botStatus?.online ? 'bg-discord-success animate-pulse' : 'bg-discord-error'}`}></div>
                <span className="text-sm font-medium" data-testid="bot-status-text">
                  {botStatus?.online ? 'Bot Online' : 'Bot Offline'}
                </span>
              </div>
              <Button 
                onClick={handleRefreshCache}
                className="bg-discord-blurple hover:bg-discord-blurple-dark px-4 py-2 font-medium"
                data-testid="button-refresh-cache"
              >
                <RotateCcw className="mr-2" size={16} />
                Refresh Cache
              </Button>
            </div>
          </div>
        </header>

        <div className="p-6 space-y-6" data-testid="dashboard-content">
          <StatsGrid />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <VerificationPanel />
            <RoleDistribution />
          </div>

          <RecentActivity />
          <CommandCenter />
        </div>
      </main>
    </div>
  );
}
