import { InstallApp } from "@/components/DeviceStatus";
import {CompassBrand} from "@/components/CompassBrand";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { motion } from "framer-motion";

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [reveal, toggle] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        toast.success(
          data?.session
            ? "Signed in."
            : "Check your email for an account confirmation link.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Authentication failed",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="compass-login min-h-[100dvh] flex items-center justify-center bg-background px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card rounded-2xl p-6 sm:p-9 w-full max-w-md shadow-xl"
      >
        <div className="text-center mb-6">
          <CompassBrand/>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">
            Project Compass
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isSignUp ? "Create your account" : "Sign in to manage your projects and tasks"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium mb-1">
              Email address
            </label>
            <Input
              id="email"
              autoComplete="email"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-12 text-base bg-muted/30 border-border/50"
            />
          </div>
          <div>
            <div className="flex justify-between items-center">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <button
                type="button"
                className="text-sm min-h-11 px-2"
                onClick={() => toggle(!reveal)}
              >
                {reveal ? "Hide" : "Show"} password
              </button>
            </div>
            <Input
              id="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              type={reveal ? "text" : "password"}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="h-12 text-base bg-muted/30 border-border/50"
            />
          </div>
          <Button type="submit" className="w-full min-h-12" disabled={loading}>
            {loading ? "Loading…" : isSignUp ? "Create Account" : "Sign In"}
          </Button>
        </form>

        {!isSignUp && (
          <button
            type="button"
            className="w-full min-h-11 text-sm mt-2"
            disabled={loading}
            onClick={async () => {
              if (
                !email.trim() ||
                !document
                  .querySelector<HTMLInputElement>("#email")
                  ?.reportValidity()
              ) {
                toast.error("Enter your account email first.");
                return;
              }
              setLoading(true);
              try {
                const { error } = await supabase.auth.resetPasswordForEmail(
                  email.trim(),
                  location.protocol === "https:" &&
                    location.hostname !== "localhost"
                    ? { redirectTo: location.origin + "/files?view=Account" }
                    : undefined,
                );
                if (error) throw error;
                toast.success(
                  "If your account is eligible, follow the email link and open Project Files → Account.",
                );
              } catch {
                toast.error(
                  "Unable to request a reset. Please try again later.",
                );
              } finally {
                setLoading(false);
              }
            }}
          >
            Forgot password?
          </button>
        )}
        <div className="mt-4 text-center">
          <button
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            {isSignUp
              ? "Already have an account? Sign in"
              : "Don't have an account? Sign up"}
          </button>
        </div>

      <InstallApp />
      </motion.div>
    </div>
  );
}
