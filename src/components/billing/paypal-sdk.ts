/**
 * Shared PayPal JS SDK loader for the billing screens.
 *
 * One script tag per browser tab; both the wallet button and the embedded
 * card fields (Advanced Credit & Debit Card payments) use the same instance.
 * The SDK is loaded with `card-fields` so `paypal.CardFields` is available.
 */

export type PaypalButtonsConfig = {
  createOrder: () => Promise<string>;
  onApprove: (data: { orderID: string }) => Promise<void> | void;
  onCancel?: () => void;
  onError?: (error: unknown) => void;
  /** Render a specific funding source (e.g. `card`), not only PayPal. */
  fundingSource?: string;
  style?: Record<string, string | number>;
};

export type PaypalButtonsInstance = {
  render: (container: HTMLElement) => Promise<void>;
  close?: () => void;
  /** Present on funding-source-specific buttons. */
  isEligible?: () => boolean;
};

export type PaypalCardFieldOptions = {
  style?: Record<string, unknown>;
  placeholder?: string;
  inputEvents?: {
    onChange?: (event: unknown) => void;
    onBlur?: (event: unknown) => void;
    onFocus?: (event: unknown) => void;
    onInputSubmitRequest?: (event: unknown) => void;
  };
};

export type PaypalCardFieldInstance = {
  render: (container: HTMLElement | string) => void;
};

export type PaypalCardFieldsConfig = {
  createOrder: () => Promise<string>;
  onApprove: (data: {
    orderID: string;
    liabilityShift?: string;
  }) => Promise<void> | void;
  onError?: (error: unknown) => void;
  style?: Record<string, unknown>;
  inputEvents?: PaypalCardFieldOptions["inputEvents"];
};

export type PaypalCardFieldsState = {
  isFormValid?: boolean;
  errors?: unknown[];
};

export type PaypalCardFieldsInstance = {
  isEligible: () => boolean;
  NumberField: (
    options?: PaypalCardFieldOptions
  ) => PaypalCardFieldInstance;
  ExpiryField: (
    options?: PaypalCardFieldOptions
  ) => PaypalCardFieldInstance;
  CVVField: (options?: PaypalCardFieldOptions) => PaypalCardFieldInstance;
  NameField: (
    options?: PaypalCardFieldOptions
  ) => PaypalCardFieldInstance;
  submit: () => Promise<void>;
  getState: () => Promise<PaypalCardFieldsState>;
};

export type PaypalSdk = {
  Buttons: (config: PaypalButtonsConfig) => PaypalButtonsInstance;
  CardFields?: (
    config: PaypalCardFieldsConfig
  ) => PaypalCardFieldsInstance;
  FUNDING?: {
    PAYPAL?: string;
    CARD?: string;
  };
};

type WindowWithPaypal = Window & { paypal?: PaypalSdk };

const SCRIPT_ID = "paypal-checkout-sdk";
let sdkPromise: Promise<PaypalSdk> | null = null;

export function loadPaypalSdk(
  clientId: string,
  sandbox: boolean
): Promise<PaypalSdk> {
  const existing = (window as WindowWithPaypal).paypal;
  // A previously loaded SDK without `card-fields` (for example after a hot
  // reload) cannot render card fields, so drop it and reload.
  if (existing?.CardFields) return Promise.resolve(existing);

  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise<PaypalSdk>((resolve, reject) => {
    const fail = () => {
      sdkPromise = null;
      reject(new Error("PayPal SDK failed to load"));
    };

    const previous = document.getElementById(
      SCRIPT_ID
    ) as HTMLScriptElement | null;
    if (previous) previous.remove();
    try {
      delete (window as WindowWithPaypal).paypal;
    } catch {
      // Non-configurable global: the new script will overwrite it.
    }

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    // `card-fields` enables `paypal.CardFields` (embedded, iframe-hosted card
    // inputs). `enable-funding=card` keeps the hosted card button available
    // as a fallback.
    const params = new URLSearchParams({
      "client-id": clientId,
      currency: "USD",
      intent: "capture",
      components: "buttons,funding-eligibility,card-fields",
      "enable-funding": "card",
    });
    // Sandbox only: guarantee the guest/card flows are offered regardless of
    // the developer's own IP location.
    if (sandbox) params.set("buyer-country", "US");
    script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    script.async = true;
    script.onload = () => {
      const sdk = (window as WindowWithPaypal).paypal;
      if (sdk) resolve(sdk);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return sdkPromise;
}
