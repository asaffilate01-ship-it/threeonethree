import { InstallApp } from "@/components/DeviceStatus";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
export function Account() {
  const [note, say] = useState(""),
    [busy, wait] = useState(false);
  return (
    <section className="grid gap-3">
      <InstallApp />
      <h2>Account security</h2>
      <article>
        <form
          className="grid gap-3 max-w-md"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget;
            const data = new FormData(form);
            const password = String(data.get("password"));
            if (password !== data.get("repeat")) {
              say("Passwords do not match.");
              return;
            }
            wait(true);
            try {
              const { error } = await supabase.auth.updateUser({ password });
              if (error) throw error;
              form.reset();
              say("Password updated.");
            } catch {
              say(
                "Could not update your password. Sign in again and check your account requirements.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          <h2>Set or change password</h2>
          <p>
            After accepting your invitation, choose a unique password with at
            least 12 characters.
          </p>
          <label>
            New password
            <input
              required
              name="password"
              type="password"
              minLength={12}
              autoComplete="new-password"
            />
          </label>
          <label>
            Confirm password
            <input
              required
              name="repeat"
              type="password"
              minLength={12}
              autoComplete="new-password"
            />
          </label>
          <button className="primary" disabled={busy}>
            Save password
          </button>
          <p role="status">{note}</p>
        </form>
      </article>
    </section>
  );
}
