import { useQuery } from "@tanstack/react-query";
import { UsersRound } from "lucide-react";
import type { RoleDistribution } from "@shared/schema";

export default function RoleDistribution() {
  const { data: roles, isLoading } = useQuery<RoleDistribution>({
    queryKey: ["/api/dashboard/roles"],
    refetchInterval: 30000
  });

  const tierRoleData = [
    { name: "Commissioner of Chaos (100+)", count: roles?.tierRoles.commissionerOfChaos || 0, color: "bg-red-500" },
    { name: "General Manager (51-99)", count: roles?.tierRoles.generalManager || 0, color: "bg-orange-500" },
    { name: "Coordinator (26-50)", count: roles?.tierRoles.coordinator || 0, color: "bg-yellow-500" },
    { name: "Position Coach (6-25)", count: roles?.tierRoles.positionCoach || 0, color: "bg-green-500" },
    { name: "Intern Scout (1-5)", count: roles?.tierRoles.internScout || 0, color: "bg-blue-500" }
  ];

  const formatRoleData = [
    { name: "Redraft", count: roles?.formatRoles.redraft || 0 },
    { name: "Dynasty", count: roles?.formatRoles.dynasty || 0 },
    { name: "Redraft BB", count: roles?.formatRoles.redraftBB || 0 },
    { name: "Dynasty BB", count: roles?.formatRoles.dynastyBB || 0 }
  ];

  if (isLoading) {
    return (
      <div className="bg-discord-surface rounded-lg border border-discord-border">
        <div className="p-6 border-b border-discord-border">
          <h3 className="text-lg font-semibold text-discord-text flex items-center">
            <UsersRound className="mr-3 text-discord-blurple" size={20} />
            Role Distribution
          </h3>
        </div>
        <div className="p-6 animate-pulse">
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex justify-between py-2">
                <div className="h-4 bg-gray-600 rounded w-48"></div>
                <div className="h-4 bg-gray-600 rounded w-8"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-discord-surface rounded-lg border border-discord-border" data-testid="role-distribution">
      <div className="p-6 border-b border-discord-border">
        <h3 className="text-lg font-semibold text-discord-text flex items-center" data-testid="role-distribution-title">
          <UsersRound className="mr-3 text-discord-blurple" size={20} />
          Role Distribution
        </h3>
        <p className="text-discord-text-muted text-sm mt-1" data-testid="role-distribution-description">
          Current tier and format role assignments
        </p>
      </div>
      <div className="p-6">
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium text-discord-text mb-3" data-testid="tier-roles-title">Tier Roles</h4>
            <div className="space-y-2">
              {tierRoleData.map((role, index) => (
                <div key={role.name} className="flex items-center justify-between py-2" data-testid={`tier-role-${index}`}>
                  <div className="flex items-center space-x-3">
                    <div className={`w-3 h-3 ${role.color} rounded-full`}></div>
                    <span className="text-sm text-discord-text" data-testid={`tier-role-name-${index}`}>{role.name}</span>
                  </div>
                  <span className="text-sm font-medium text-discord-text" data-testid={`tier-role-count-${index}`}>
                    {role.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-discord-border pt-4">
            <h4 className="text-sm font-medium text-discord-text mb-3" data-testid="format-roles-title">Format Roles</h4>
            <div className="grid grid-cols-2 gap-2">
              {formatRoleData.map((format, index) => (
                <div key={format.name} className="bg-discord-bg rounded p-3 text-center" data-testid={`format-role-${index}`}>
                  <div className="text-lg font-bold text-discord-text" data-testid={`format-role-count-${index}`}>
                    {format.count}
                  </div>
                  <div className="text-xs text-discord-text-muted" data-testid={`format-role-name-${index}`}>
                    {format.name}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
