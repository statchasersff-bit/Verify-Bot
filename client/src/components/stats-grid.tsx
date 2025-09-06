import { useQuery } from "@tanstack/react-query";
import { UserCheck, Trophy, Clock, Database } from "lucide-react";
import type { DashboardStats } from "@shared/schema";

export default function StatsGrid() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
    refetchInterval: 30000
  });

  const statCards = [
    {
      title: "Total Verified Users",
      value: stats?.verifiedUsers || 0,
      icon: UserCheck,
      color: "bg-discord-success bg-opacity-20",
      iconColor: "text-discord-success",
      subtext: "+23 this week"
    },
    {
      title: "Active Leagues",
      value: stats?.activeLeagues || 0,
      icon: Trophy,
      color: "bg-discord-blurple bg-opacity-20",
      iconColor: "text-discord-blurple",
      subtext: "From 2024 season"
    },
    {
      title: "Pending Verifications",
      value: stats?.pendingVerifications || 0,
      icon: Clock,
      color: "bg-discord-warning bg-opacity-20",
      iconColor: "text-discord-warning",
      subtext: "Awaiting codes"
    },
    {
      title: "Cache Updated",
      value: stats?.cacheLastUpdate || "Never",
      icon: Database,
      color: "bg-discord-success bg-opacity-20",
      iconColor: "text-discord-success",
      subtext: "Next: 4h remaining"
    }
  ];

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-discord-surface rounded-lg p-6 border border-discord-border animate-pulse">
            <div className="h-4 bg-gray-600 rounded mb-2"></div>
            <div className="h-8 bg-gray-600 rounded mb-4"></div>
            <div className="h-3 bg-gray-600 rounded"></div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" data-testid="stats-grid">
      {statCards.map((card, index) => {
        const Icon = card.icon;
        return (
          <div key={card.title} className="bg-discord-surface rounded-lg p-6 border border-discord-border" data-testid={`stat-card-${index}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-discord-text-muted text-sm font-medium" data-testid={`stat-title-${index}`}>{card.title}</p>
                <p className="text-2xl font-bold text-discord-text mt-1" data-testid={`stat-value-${index}`}>
                  {typeof card.value === 'number' ? card.value.toLocaleString() : card.value}
                </p>
              </div>
              <div className={`w-12 h-12 ${card.color} rounded-lg flex items-center justify-center`}>
                <Icon className={`${card.iconColor} text-xl`} size={24} />
              </div>
            </div>
            <div className="flex items-center mt-4 text-sm">
              <span className="text-discord-text-muted" data-testid={`stat-subtext-${index}`}>
                {card.subtext}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
