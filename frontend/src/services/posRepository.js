import { apiRequest } from "./apiClient.js";

// POS persistence boundary. These methods intentionally call the APIs directly
// instead of shared storage repositories, which mirror data into LocalStorage.
export const posRepository = {
  async loadProducts() {
    const rows = await apiRequest("/items?limit=all");
    return Array.isArray(rows) ? rows : rows?.data || [];
  },
  async loadCustomers() {
    const rows = await apiRequest("/parties?limit=all");
    return Array.isArray(rows) ? rows : rows?.data || [];
  },
  async saveCustomer(customer) {
    return apiRequest("/parties", { method: "POST", body: JSON.stringify(customer) });
  },
  async saveProduct(product) {
    return apiRequest("/items", { method: "POST", body: JSON.stringify(product) });
  },
  async loadDrafts() {
    const rows = await apiRequest("/pos/drafts");
    return Array.isArray(rows) ? rows : rows?.data || [];
  },
  async saveDraft(draft, expectedUpdatedAt = null) {
    if (!draft?.id) throw new Error("A draft ID is required.");
    return apiRequest(`/pos/drafts/${encodeURIComponent(draft.id)}`, {
      method: "PUT",
      headers: expectedUpdatedAt ? { "If-Match": String(expectedUpdatedAt) } : {},
      body: JSON.stringify(draft),
    });
  },
  async deleteDraft(id) {
    return apiRequest(`/pos/drafts/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  async finalizeDraft(id, payload) {
    return apiRequest(`/pos/drafts/${encodeURIComponent(id)}/finalize`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  async loadCompletedBills({ page = 1, limit = 50 } = {}) {
    const query = new URLSearchParams({ type: "sale", page: String(page), limit: String(limit) });
    const rows = await apiRequest(`/transactions?${query}`);
    return Array.isArray(rows) ? rows : rows?.data || [];
  },
};
