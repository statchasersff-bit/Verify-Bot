import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UserCheck, Send } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function VerificationPanel() {
  const [selectedChannel, setSelectedChannel] = useState("#verify-here");
  const [isDeploying, setIsDeploying] = useState(false);
  const { toast } = useToast();

  const channels = [
    "#verify-here",
    "#general",
    "#welcome"
  ];

  const verificationSteps = [
    { number: 1, text: "User clicks \"Verify\" button" },
    { number: 2, text: "Enters Sleeper username" },
    { number: 3, text: "Bot provides verification code" },
    { number: 4, text: "User adds code to team name" },
    { number: "✓", text: "Bot verifies and assigns roles" }
  ];

  const handleDeploy = async () => {
    setIsDeploying(true);
    try {
      // In a real implementation, this would send a command to the Discord bot
      await new Promise(resolve => setTimeout(resolve, 2000)); // Simulate API call
      toast({
        title: "Verification Panel Deployed",
        description: `Panel successfully posted to ${selectedChannel}`,
      });
    } catch (error) {
      toast({
        title: "Deployment Failed",
        description: "Failed to deploy verification panel",
        variant: "destructive",
      });
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <div className="bg-discord-surface rounded-lg border border-discord-border" data-testid="verification-panel">
      <div className="p-6 border-b border-discord-border">
        <h3 className="text-lg font-semibold text-discord-text flex items-center" data-testid="verification-panel-title">
          <UserCheck className="mr-3 text-discord-blurple" size={20} />
          Verification Setup
        </h3>
        <p className="text-discord-text-muted text-sm mt-1" data-testid="verification-panel-description">
          Configure verification panel in Discord channels
        </p>
      </div>
      <div className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-discord-text mb-2" data-testid="label-target-channel">
            Target Channel
          </label>
          <Select value={selectedChannel} onValueChange={setSelectedChannel}>
            <SelectTrigger className="w-full bg-discord-bg border-discord-border text-discord-text" data-testid="select-channel">
              <SelectValue placeholder="Select a channel" />
            </SelectTrigger>
            <SelectContent className="bg-discord-bg border-discord-border">
              {channels.map((channel) => (
                <SelectItem key={channel} value={channel} className="text-discord-text hover:bg-discord-surface" data-testid={`option-${channel}`}>
                  {channel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="bg-discord-bg rounded-lg p-4 border border-discord-border">
          <h4 className="text-sm font-medium text-discord-text mb-3" data-testid="verification-flow-title">
            Verification Flow Preview
          </h4>
          <div className="space-y-3">
            {verificationSteps.map((step, index) => (
              <div key={index} className="flex items-center space-x-3 text-sm" data-testid={`verification-step-${index}`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                  step.number === "✓" ? "bg-discord-success" : "bg-discord-blurple"
                }`}>
                  {step.number}
                </div>
                <span className="text-discord-text-muted">{step.text}</span>
              </div>
            ))}
          </div>
        </div>

        <Button 
          onClick={handleDeploy}
          disabled={isDeploying}
          className="w-full bg-discord-blurple hover:bg-discord-blurple-dark text-white font-medium py-3"
          data-testid="button-deploy-verification"
        >
          {isDeploying ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
              Deploying...
            </>
          ) : (
            <>
              <Send className="mr-2" size={16} />
              Deploy Verification Panel
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
