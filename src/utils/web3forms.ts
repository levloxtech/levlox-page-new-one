export const WEB3FORMS_ACCESS_KEY = '995f1f7d-70dd-429b-9baa-60c9eeb80eff';

export interface Web3FormsResponse {
  success: boolean;
  message: string;
}

export async function submitWeb3Form(
  data: Record<string, string | number | boolean | undefined> | FormData
): Promise<Web3FormsResponse> {
  try {
    let response: Response;

    if (data instanceof FormData) {
      if (!data.has('access_key')) {
        data.append('access_key', WEB3FORMS_ACCESS_KEY);
      }
      response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
        },
        body: data,
      });
    } else {
      const replyEmail =
        (typeof data.replyto === 'string' && data.replyto) ||
        (typeof data.email === 'string' && data.email) ||
        (typeof data['Email Address'] === 'string' && data['Email Address']) ||
        undefined;

      const payload = {
        access_key: WEB3FORMS_ACCESS_KEY,
        ...(replyEmail ? { replyto: replyEmail } : {}),
        ...data,
      };

      response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
    }

    const rawText = await response.text();
    let result: { success?: boolean; message?: string } = {};
    try {
      result = JSON.parse(rawText);
    } catch {
      return {
        success: false,
        message: `Unexpected server response (${response.status}). Please try again.`,
      };
    }

    return {
      success: Boolean(response.ok && result.success),
      message: result.message || (response.ok ? 'Submission successful!' : 'Submission failed.'),
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Network error. Please try again later.',
    };
  }
}
