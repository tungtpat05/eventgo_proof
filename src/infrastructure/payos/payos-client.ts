import { PayOS, type Webhook, type WebhookData } from '@payos/node';
import QRCode from 'qrcode';

export interface PayOSBeneficiaryConfig {
  bankName: string;
  bankBin: string;
  accountNumber: string;
  accountName: string;
}

export function getPayOSBeneficiaryConfig(
  envSource: Record<string, string | undefined> = process.env
): PayOSBeneficiaryConfig {
  return {
    bankName: envSource.PAYOS_BANK_NAME?.trim() || '',
    bankBin: envSource.PAYOS_BANK_BIN?.trim() || '',
    accountNumber: envSource.PAYOS_ACCOUNT_NUMBER?.trim() || '',
    accountName: envSource.PAYOS_ACCOUNT_NAME?.trim() || '',
  };
}

export function checkPayOSConfigured(
  envSource: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    envSource.PAYOS_CLIENT_ID &&
      envSource.PAYOS_API_KEY &&
      envSource.PAYOS_CHECKSUM_KEY
  );
}

// Read PayOS credentials from environment variables
const clientId = process.env.PAYOS_CLIENT_ID || '';
const apiKey = process.env.PAYOS_API_KEY || '';
const checksumKey = process.env.PAYOS_CHECKSUM_KEY || '';

export const isPayOSConfigured = checkPayOSConfigured();

// Initialize PayOS client
export const payOS = new PayOS({ clientId, apiKey, checksumKey });

export interface CreatePaymentLinkRequest {
  orderCode: number;
  amount: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
  buyerName?: string;
  buyerEmail?: string;
  items?: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
}

export interface PaymentLinkResult {
  checkoutUrl: string;
  qrCode: string;
  orderCode: number;
  amount: number;
  status: string;
  accountNumber: string;
  accountName: string;
  bin: string;
  bankName: string;
  description: string;
}

export async function createPayOSPaymentLink(
  request: CreatePaymentLinkRequest,
  configuredOverride: boolean = checkPayOSConfigured()
): Promise<PaymentLinkResult> {
  if (!configuredOverride) {
    throw new Error(
      'PayOS chưa được cấu hình. Vui lòng thiết lập PAYOS_CLIENT_ID, PAYOS_API_KEY và PAYOS_CHECKSUM_KEY.'
    );
  }

  const beneficiary = getPayOSBeneficiaryConfig();

  try {
    const paymentLinkRes = await payOS.paymentRequests.create({
      orderCode: request.orderCode,
      amount: request.amount,
      description: request.description.slice(0, 25), // PayOS allows max 25 chars for description
      returnUrl: request.returnUrl,
      cancelUrl: request.cancelUrl,
      items: request.items,
      buyerName: request.buyerName,
      buyerEmail: request.buyerEmail,
    });

    // PayOS returns the VietQR string (e.g. 0002010102123857...). Convert to data URL image
    let qrImage = paymentLinkRes.qrCode;
    if (
      paymentLinkRes.qrCode &&
      !paymentLinkRes.qrCode.startsWith('http') &&
      !paymentLinkRes.qrCode.startsWith('data:')
    ) {
      qrImage = await QRCode.toDataURL(paymentLinkRes.qrCode, {
        margin: 1,
        width: 320,
        errorCorrectionLevel: 'M',
      });
    }

    return {
      checkoutUrl: paymentLinkRes.checkoutUrl,
      qrCode: qrImage,
      orderCode: paymentLinkRes.orderCode,
      amount: paymentLinkRes.amount,
      status: paymentLinkRes.status,
      accountNumber: paymentLinkRes.accountNumber || beneficiary.accountNumber,
      accountName: paymentLinkRes.accountName || beneficiary.accountName,
      bin: paymentLinkRes.bin || beneficiary.bankBin,
      bankName: beneficiary.bankName,
      description: paymentLinkRes.description || request.description,
    };
  } catch (error: unknown) {
    console.error('PayOS paymentRequests.create error:', error);
    const message = error instanceof Error ? error.message : 'Không xác định';
    throw new Error(`Lỗi tạo cổng thanh toán PayOS: ${message}`);
  }
}

export async function getPayOSPaymentLinkInformation(
  orderCode: number | string,
  configuredOverride: boolean = checkPayOSConfigured()
) {
  if (!configuredOverride) {
    return null;
  }
  try {
    const paymentLink = await payOS.paymentRequests.get(Number(orderCode));
    return paymentLink;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : error;
    console.error('getPayOSPaymentLinkInformation error:', message);
    return null;
  }
}

export async function verifyPayOSWebhookData(
  webhookBody: unknown,
  configuredOverride: boolean = checkPayOSConfigured()
): Promise<WebhookData> {
  if (!configuredOverride) {
    throw new Error('PayOS webhook chưa được cấu hình chữ ký xác thực.');
  }
  return payOS.webhooks.verify(webhookBody as Webhook);
}
