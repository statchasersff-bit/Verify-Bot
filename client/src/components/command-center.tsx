import { useState } from "react";
import { Send, RotateCcw, UsersRound, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";

export default function CommandCenter() {
  const [executingCommand, setExecutingCommand] = useState<string | null>(null);
  const { toast } = useToast();

  const commands = [
    {
      id: "setup_verify",
      icon: Send,
      title: "Setup Verify",
      subtitle: "/setup_verify",
      color: "bg-discord-blurple hover:bg-discord-blurple-dark",
      description: "Deploy verification panel to channel"
    },
    {
      id: "refresh_cache",
      icon: RotateCcw,
      title: "Refresh Cache",
      subtitle: "/refresh_cache",
      color: "bg-discord-success hover:bg-green-600",
      description: "Update Sleeper data cache"
    },
    {
      id: "rolesync",
      icon: UsersRound,
      title: "Role Sync",
      subtitle: "/rolesync",
      color: "bg-discord-warning hover:bg-yellow-600",
      description: "Sync user roles with current data"
    },
    {
      id: "whois",
      icon: Search,
      title: "Who Is",
      subtitle: "/whois",
      color: "bg-purple-600 hover:bg-purple-700",
      description: "Look up user information"
    }
  ];

  const handleCommand = async (commandId: string) => {
    if (commandId !== "refresh_cache") {
      toast({
        title: "Command Not Available",
        description: "This command can only be executed in Discord",
        variant: "destructive",
      });
      return;
    }

    setExecutingCommand(commandId);
    try {
      await apiRequest("POST", "/api/commands/execute", {
        command: commandId
      });
      
      toast({
        title: "Command Executed",
        description: "Cache refresh initiated successfully",
      });
      
      // Invalidate relevant queries to refresh the dashboard
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/cache/status"] });
      
    } catch (error) {
      toast({
        title: "Command Failed",
        description: "Failed to execute command",
        variant: "destructive",
      });
    } finally {
      setExecutingCommand(null);
    }
  };

  return (
    <div className="bg-discord-surface rounded-lg border border-discord-border" data-testid="command-center">
      <div className="p-6 border-b border-discord-border">
        <h3 className="text-lg font-semibold text-discord-text flex items-center" data-testid="command-center-title">
          <Send className="mr-3 text-discord-blurple" size={20} />
          Quick Actions
        </h3>
        <p className="text-discord-text-muted text-sm mt-1" data-testid="command-center-description">
          Execute bot commands and administrative tasks
        </p>
      </div>
      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {commands.map((command) => {
            const Icon = command.icon;
            const isExecuting = executingCommand === command.id;
            
            return (
              <Button
                key={command.id}
                onClick={() => handleCommand(command.id)}
                disabled={isExecuting}
                className={`${command.color} text-white p-4 h-auto text-center transition-colors group flex flex-col space-y-2`}
                data-testid={`button-command-${command.id}`}
              >
                {isExecuting ? (
                  <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Icon 
                    size={24} 
                    className="group-hover:scale-110 transition-transform" 
                  />
                )}
                <div>
                  <div className="text-sm font-medium" data-testid={`command-title-${command.id}`}>
                    {command.title}
                  </div>
                  <div className="text-xs opacity-75" data-testid={`command-subtitle-${command.id}`}>
                    {command.subtitle}
                  </div>
                </div>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
