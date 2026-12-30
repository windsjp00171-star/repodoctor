// 公開顯示的售價，由部署平台的環境變數決定（公開 repo 不放定價）。沒設就不顯示價格。
// ★ 真正收多少錢由付款後端的 ECPAY_PRICE 決定；改價時兩邊要一起改（docs/SETUP.md 第 8 節）。
const amount = (v: string | undefined) => (/^[1-9]\d*$/.test(v ?? "") ? Number(v) : null);

export const AI_PRICE = amount(process.env.NEXT_PUBLIC_AI_PRICE);
export const AI_LATER_PRICE = amount(process.env.NEXT_PUBLIC_AI_LATER_PRICE);
export const AI_ON_SALE = process.env.NEXT_PUBLIC_AI_ON_SALE === "true";
