/**
 * Terms a customer accepts before submitting a staff link. The owner can
 * replace them in Site Settings; these are the defaults (a starting draft,
 * not legal advice — have them reviewed).
 */
export const DEFAULT_LINK_TERMS = {
  zh: `1. 我们是授权经销商，不是运营商本身。套餐价格、优惠和条款以运营商最终确认为准，可能随时变动；价格为加元，不含税。
2. 你提交资料后，店员会与你联系确认。提交不等于签约，套餐在你与运营商确认并激活后才生效。
3. 后付费套餐需要运营商进行信用审核，你同意我们把你提交的资料交给运营商用于开户和审核。
4. 如果你选择转入原号码，你授权我们代你向现运营商办理转号。转号可能导致你与现运营商的合约提前终止，相关费用由你自行承担。
5. 你确认所填写的资料真实、准确，并属于你本人或你有权代为提供。
6. 证件号、信用卡号和账户号加密保存，只有店员可以查看，每次查看都有记录；询单结束 30 天后自动删除。我们不会保存信用卡安全码（CVV）。`,
  en: `1. We are an authorized dealer, not the carrier. Plan prices, offers and terms are confirmed by the carrier and can change at any time. Prices are in CAD and exclude taxes.
2. After you submit, a staff member will contact you to confirm. Submitting is not a contract: the plan starts only once it's confirmed with the carrier and activated.
3. Postpaid plans need a credit check by the carrier. You agree that we can give the details you submit to the carrier to open your account and run that check.
4. If you keep your number, you authorize us to request the transfer from your current carrier on your behalf. Transferring may end your current contract early; any fees from that are yours.
5. You confirm that the details you enter are true and accurate, and are yours or that you have the right to provide them.
6. ID, credit card and account numbers are stored encrypted. Only staff can view them, and every view is logged. They are deleted 30 days after your inquiry is closed. We never store your card's security code (CVV).`,
} as const

export function linkTerms(
  locale: "zh" | "en",
  custom: { linkTermsZh?: string | null; linkTermsEn?: string | null } | null
) {
  const own = locale === "zh" ? custom?.linkTermsZh : custom?.linkTermsEn
  return own?.trim() ? own.trim() : DEFAULT_LINK_TERMS[locale]
}
