import crypto from 'node:crypto';

export interface RazorpayOrderResult {
  orderId: string;
  keyId: string;
  amountPaise: number;
  currency: 'INR';
  mode: 'test' | 'live';
  sandboxSignatureHint: string;
}

export function getRazorpayConfig() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_doonpeak_sandbox',
    keySecret: process.env.RAZORPAY_KEY_SECRET || 'doonpeak_test_secret_change_in_prod',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || 'doonpeak_rzp_webhook_secret_2026',
    mode: (process.env.RAZORPAY_MODE === 'live' ? 'live' : 'test') as 'test' | 'live',
  };
}

export function computeRazorpaySignature(orderId: string, paymentId: string): string {
  const { keySecret } = getRazorpayConfig();
  return crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
}

export function verifyRazorpayPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
  const expected = computeRazorpaySignature(orderId, paymentId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(rawBody: string, headerSignature: string): boolean {
  const { webhookSecret } = getRazorpayConfig();
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(headerSignature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createRazorpayOrder(params: {
  bookingRef: string;
  amountInr: number;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResult> {
  const cfg = getRazorpayConfig();
  const amountPaise = Math.round(params.amountInr * 100);
  const isRealTestKey = cfg.keyId.startsWith('rzp_test_') && !cfg.keyId.includes('sandbox');

  if (cfg.mode === 'live' || isRealTestKey) {
    let liveError: Error | null = null;
    try {
      const auth = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: params.bookingRef,
          notes: params.notes || {},
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { id: string };
        return {
          orderId: data.id,
          keyId: cfg.keyId,
          amountPaise,
          currency: 'INR',
          mode: cfg.mode,
          sandboxSignatureHint: '',
        };
      }
      const errBody = await res.text().catch(() => '');
      liveError = new Error(`Razorpay API error (${res.status}): ${errBody || res.statusText}`);
    } catch (err) {
      liveError = err instanceof Error ? err : new Error('Razorpay API request failed');
    }
    if (cfg.mode === 'live') {
      throw liveError || new Error('Unable to create live Razorpay order');
    }
  }

  const orderId = `order_${crypto.randomBytes(7).toString('hex')}`;
  return {
    orderId,
    keyId: cfg.keyId,
    amountPaise,
    currency: 'INR',
    mode: 'test',
    sandboxSignatureHint: computeRazorpaySignature(orderId, 'pay_sandbox_pending'),
  };
}
