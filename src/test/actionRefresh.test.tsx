import { it, vi, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ActionCentre from "@/pages/ActionCentre";
import { useActionCentre } from "@/hooks/useOperationsWorkspace";
vi.mock("@/hooks/useOperationsWorkspace", () => ({ useActionCentre: vi.fn() }));
afterEach(cleanup);
function show(error: Error | null = null) {
  const refetch = vi.fn();
  const data = [
    { id: "1", title: "Renew contract", date: "2000-01-01" },
    { id: "2", title: "Review artwork", date: null },
  ].map((item) => ({
    ...item,
    source: "Work",
    link: "/tasks",
    context: "Project",
    status: "open",
    priority: "high",
  }));
  vi.mocked(useActionCentre).mockReturnValue({
    refetch,
    data,
    error,
    isFetching: false,
  } as unknown as ReturnType<typeof useActionCentre>);
  render(
    <MemoryRouter>
      <ActionCentre />
    </MemoryRouter>,
  );
  return refetch;
}
const click = (name: RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
it("offers retry without disclosing server details", () => {
  const refetch = show(new Error("private server error"));
  expect(screen.queryByText(/private server error/)).toBeNull();
  click(/Retry/);
  expect(refetch).toHaveBeenCalledTimes(1);
});
it("combines deadlines and search and clears filters", () => {
  const refetch = show();
  click(/Refresh actions/);
  expect(refetch).toHaveBeenCalledTimes(1);
  click(/Overdue/);
  expect(screen.queryByText("Review artwork")).toBeNull();
  fireEvent.change(screen.getByLabelText("Search actions"), {
    target: { value: "artwork" },
  });
  expect(screen.getByText(/No matches/)).toBeTruthy();
  click(/Clear filters/);
  expect(screen.getAllByText("Renew contract").length).toBeGreaterThan(0);
  click(/Need a date/);
  expect(screen.queryByText("Renew contract")).toBeNull();
  expect(screen.getAllByText("Review artwork").length).toBeGreaterThan(0);
});
