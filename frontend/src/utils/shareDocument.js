export async function shareDocumentDetails({ title, number, party, amount, balance, phone, date, description }) {
  const lines = [title, number ? `No.: ${number}` : "", party ? `Party: ${party}` : "", date ? `Date: ${date}` : "", amount != null ? `Amount: ₹${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "", balance != null ? `Balance: ₹${Number(balance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "", description || ""]
    .filter(Boolean);
  const text = lines.join("\n");
  const shareData = { title: title || "Business document", text };

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share(shareData);
      return true;
    } catch (error) {
      if (error?.name === "AbortError") return true;
    }
  }

  const digits = String(phone || "").replace(/\D/g, "");
  const recipient = digits.length >= 8 ? digits : "";
  const whatsappUrl = `https://wa.me/${recipient}?text=${encodeURIComponent(text)}`;
  const opened = window.open(whatsappUrl, "_blank");
  if (opened) opened.opener = null;
  return Boolean(opened);
}
