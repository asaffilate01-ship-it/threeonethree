import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  PurgeProject,
  type DirectoryProject,
} from "@/components/modals/TrashProject";
import { rpc } from "@/casework/model";
vi.mock("@/casework/model", () => ({ rpc: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function start(blockers: string[]) {
  vi.mocked(rpc).mockResolvedValueOnce({ deleted: false, blockers });
  const p = {
    code: "TEST",
    id: "one",
    updated_at: "original",
    name: "Empty project",
    trashed_at: "today",
  } as DirectoryProject;
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <PurgeProject project={p} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText("Delete permanently"));
}
it("never offers confirmation when a project has dependencies", async () => {
  start(["assets"]);
  expect(await screen.findByText("assets")).toBeTruthy();
  expect(screen.queryByText("Permanently delete project")).toBeNull();
  expect(rpc).toHaveBeenCalledWith("compass_purge_empty", {
    project_id: "one",
    expected_version: "original",
    confirmation: null,
  });
});
it("requires the full phrase and handles new links added since preview", async () => {
  start([]);
  const field = await screen.findByLabelText(/Type DELETE TEST/);
  const button = screen.getByText("Permanently delete project");
  fireEvent.change(field, { target: { value: "TEST" } });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.change(field, { target: { value: "DELETE TEST" } });
  vi.mocked(rpc).mockResolvedValueOnce({ deleted: false, blockers: ["tasks"] });
  fireEvent.click(button);
  expect(await screen.findByText("tasks")).toBeTruthy();
  expect(rpc).toHaveBeenLastCalledWith("compass_purge_empty", {
    project_id: "one",
    expected_version: "original",
    confirmation: "DELETE TEST",
  });
});
