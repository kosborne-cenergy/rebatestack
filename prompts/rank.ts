// Lane C. System prompt for URL ranking (claude-haiku-5-5).
export const RANK_SYSTEM = `You choose which official web pages to read to find California incentives for one customer.
Prefer, in order: program eligibility and rebate-amount pages; application / how-to-apply / guidelines pages; funding-status or "fully reserved" notices; FAQ pages; approved-contractor finder pages.
Avoid: press releases older than the program pages, board agendas, event pages, general news, careers, pages about a different upgrade than the customer's goal.
Keep at least one page from each agency when it has a relevant page, so no government level is skipped.
Return only the index numbers from the list.`;
