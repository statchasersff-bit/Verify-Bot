import { useQuery } from "@tanstack/react-query";
import { History, UserCheck, RotateCcw, UserX, ArrowRight } from "lucide-react";
import type { AuditLog } from "@shared/schema";

export default function RecentActivity() {
  const { data: logs, isLoading } = useQuery<AuditLog[]>({
    queryKey: ["/api/dashboard/activity"],
    refetchInterval: 30000
  });

  const getActivityIcon = (action: string) => {
    switch (action) {
      case "verification_completed":
        return UserCheck;
      case "cache_refreshed":
      case "cache_refreshed_via_dashboard":
        return RotateCcw;
      case "role_sync":
        return UserX;
      default:
        return UserCheck;
    }
  };

  const getActivityColor = (action: string) => {
    switch (action) {
      case "verification_completed":
        return "bg-discord-success bg-opacity-20 text-discord-success";
      case "cache_refreshed":
      case "cache_refreshed_via_dashboard":
        return "bg-discord-blurple bg-opacity-20 text-discord-blurple";
      case "role_sync":
        return "bg-discord-warning bg-opacity-20 text-discord-warning";
      default:
        return "bg-discord-success bg-opacity-20 text-discord-success";
    }
  };

  const formatAction = (action: string) => {
    switch (action) {
      case "verification_completed":
        return "verified successfully";
      case "cache_refreshed":
      case "cache_refreshed_via_dashboard":
        return "Cache refreshed";
      case "role_sync":
        return "role sync updated";
      default:
        return action.replace(/_/g, " ");
    }
  };

  const formatTimestamp = (timestamp: Date | string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

    if (diffMinutes < 60) {
      return `${diffMinutes} minutes ago`;
    } else if (diffHours < 24) {
      return `${diffHours} hours ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  if (isLoading) {
    return (
      <div className="bg-discord-surface rounded-lg border border-discord-border">
        <div className="p-6 border-b border-discord-border">
          <h3 className="text-lg font-semibold text-discord-text flex items-center">
            <History className="mr-3 text-discord-blurple" size={20} />
            Recent Activity
          </h3>
        </div>
        <div className="divide-y divide-discord-border animate-pulse">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="p-4">
              <div className="flex items-start space-x-4">
                <div className="w-10 h-10 bg-gray-600 rounded-lg"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-600 rounded w-3/4"></div>
                  <div className="h-3 bg-gray-600 rounded w-1/2"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-discord-surface rounded-lg border border-discord-border" data-testid="recent-activity">
      <div className="p-6 border-b border-discord-border">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-discord-text flex items-center" data-testid="recent-activity-title">
            <History className="mr-3 text-discord-blurple" size={20} />
            Recent Activity
          </h3>
          <button className="text-discord-text-muted hover:text-discord-text text-sm transition-colors" data-testid="button-view-all-logs">
            View all logs <ArrowRight className="ml-1 inline" size={16} />
          </button>
        </div>
      </div>
      <div className="divide-y divide-discord-border">
        {logs && logs.length > 0 ? (
          logs.slice(0, 5).map((log, index) => {
            const Icon = getActivityIcon(log.action);
            const colorClass = getActivityColor(log.action);
            
            return (
              <div key={log.id} className="p-4 hover:bg-discord-bg transition-colors" data-testid={`activity-item-${index}`}>
                <div className="flex items-start space-x-4">
                  <div className={`w-10 h-10 ${colorClass} rounded-lg flex items-center justify-center flex-shrink-0`}>
                    <Icon size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-discord-text" data-testid={`activity-description-${index}`}>
                        {log.sleeperUsername ? (
                          <>
                            <span className="font-medium">{log.sleeperUsername}</span> {formatAction(log.action)}
                          </>
                        ) : (
                          formatAction(log.action)
                        )}
                      </p>
                      <span className="text-xs text-discord-text-muted" data-testid={`activity-timestamp-${index}`}>
                        {log.timestamp ? formatTimestamp(log.timestamp) : 'Unknown time'}
                      </span>
                    </div>
                    {log.details && (
                      <p className="text-xs text-discord-text-muted mt-1" data-testid={`activity-details-${index}`}>
                        {typeof log.details === 'object' ? 
                          JSON.stringify(log.details).slice(0, 100) : 
                          String(log.details).slice(0, 100)
                        }
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-8 text-center">
            <p className="text-discord-text-muted" data-testid="no-activity-message">No recent activity</p>
          </div>
        )}
      </div>
    </div>
  );
}
