import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { comparisonName } from "@/hooks/useDirectory";
import EditProjectModal from "@/components/modals/EditProjectModal";
import type { Project } from "@/hooks/useProjectData";

const update = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ update }) },
}));
afterEach(cleanup);
it("groups spelling variants for review while keeping markets distinct", () => {
  expect(comparisonName("Name UK - ON")).toEqual(comparisonName("Name-UK"));
  expect(comparisonName("Name UK")).not.toEqual(comparisonName("Name DE"));
});
it.each([true, false])(
  "checks the original version and only saves changed fields, success %s",
  async (ok) => {
    const q = {
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      maybeSingle: vi
        .fn()
        .mockResolvedValue({ error: null, data: ok ? { id: "one" } : null }),
    };
    update.mockReturnValue(q);
    const close = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EditProjectModal
          project={
            {
              id: "one",
              code: "keep",
              name: "Before",
              updated_at: "v1",
              stage: "started",
              territory: "INT",
            } as Project
          }
          open
          onOpenChange={close}
        />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Project name"), {
      target: { value: "After " },
    });
    fireEvent.click(screen.getByText("Business"));
    fireEvent.change(screen.getByLabelText("Industry"), {
      target: { value: "Education" },
    });
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(q.maybeSingle).toHaveBeenCalled());
    expect(update).toHaveBeenLastCalledWith({
      name: "After",
      industry: "Education",
    });
    expect(q.eq).toHaveBeenCalledWith("id", "one");
    expect(q.eq).toHaveBeenCalledWith("updated_at", "v1");
    if (ok) expect(close).toHaveBeenCalledWith(false);
    else {
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "record changed",
      );
      expect(close).not.toHaveBeenCalled();
    }
  },
);
