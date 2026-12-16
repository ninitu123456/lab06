/**
 * Logger duy nhất của package, ghi ra stderr.
 * Không log nội dung diff, token hay header Authorization.
 */
export const log = (message: string): void => {
  console.error(`[mcp-pr-reviewer] ${message}`);
};
