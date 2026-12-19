import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/contexts/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useMyProjectMemberships } from "./useProjectData";
import { useOperationsPermission } from "./useOperationsWorkspace";

const site = z.object({
  id: z.string().uuid(),
  title: z.string(),
  workspace: z.string(),
  published: z.boolean(),
});
export function useInventory(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["inventory", user?.id],
    enabled: enabled && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_settings")
        .select("project_id,setting_value")
        .eq("setting_group", "inventory")
        .eq("setting_key", "lovable");
      if (error) throw error;
      const map = new Map<string, z.infer<typeof site>>();
      for (const row of data) {
        const parsed = site.parse(JSON.parse(row.setting_value || "null"));
        map.set(row.project_id, parsed);
      }
      return map;
    },
  });
}
export function useDirectoryAccess() {
  const admin =
    useOperationsPermission().data?.roles.includes("admin") === true;
  const { data } = useMyProjectMemberships();
  return {
    admin,
    editable: (id: string) =>
      admin ||
      data?.some(
        (m) => m.project_id === id && ["edit", "full"].includes(m.access_level),
      ),
  };
}
export const comparisonName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\s*-\s*on\s*$/i, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
