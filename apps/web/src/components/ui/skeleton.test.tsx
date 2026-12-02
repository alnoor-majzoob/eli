import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Skeleton } from "./skeleton";

describe("skeleton", () => {
  it("renders a decorative shimmer block", () => {
    render(<Skeleton data-testid="skeleton" className="h-4 w-24" />);

    const skeleton = screen.getByTestId("skeleton");
    expect(skeleton).toHaveClass("skeleton", "rounded-md", "h-4", "w-24");
    expect(skeleton).toHaveAttribute("aria-hidden", "true");
  });
});
