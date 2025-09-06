import { Shield, BarChart3, UserCheck, UsersRound, Database, FileText, Settings } from "lucide-react";

export default function Sidebar() {
  const navItems = [
    { 
      icon: BarChart3, 
      label: "Dashboard", 
      active: true 
    },
    { 
      icon: UserCheck, 
      label: "Verification", 
      active: false 
    },
    { 
      icon: UsersRound, 
      label: "Role Management", 
      active: false 
    },
    { 
      icon: Database, 
      label: "Cache Status", 
      active: false 
    },
    { 
      icon: FileText, 
      label: "Audit Logs", 
      active: false 
    },
    { 
      icon: Settings, 
      label: "Settings", 
      active: false 
    }
  ];

  return (
    <aside className="w-64 bg-discord-surface border-r border-discord-border flex flex-col" data-testid="sidebar">
      <div className="p-4 border-b border-discord-border">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-discord-blurple rounded-lg flex items-center justify-center">
            <Shield className="text-white text-lg" size={20} />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-discord-text" data-testid="text-app-title">StatChasers</h1>
            <p className="text-xs text-discord-text-muted" data-testid="text-app-subtitle">Verify Bot Dashboard</p>
          </div>
        </div>
      </div>
      
      <nav className="flex-1 p-4 space-y-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.label}
              href="#"
              className={`flex items-center space-x-3 p-3 rounded-lg transition-colors ${
                item.active
                  ? "bg-discord-blurple text-white"
                  : "hover:bg-gray-600 text-discord-text-muted hover:text-white"
              }`}
              data-testid={`nav-${item.label.toLowerCase().replace(' ', '-')}`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </a>
          );
        })}
      </nav>
    </aside>
  );
}
