import axios from 'axios';
import { env } from '../../config/env.js';

const WHATSAPP_API_URL = `https://graph.facebook.com/v18.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

export async function sendMessage(to: string, message: string) {
  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        to: to,
        type: 'text',
        text: { body: message },
      },
      {
        headers: {
          'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  } catch (error: any) {
    console.error('Error sending WhatsApp message:', error.response?.data || error.message);
    throw error;
  }
}

export async function sendInteractiveButtons(to: string, bodyText: string, buttons: { id: string, title: string }[], headerText: string | null = null) {
  try {
    const buttonObjects = buttons.slice(0, 3).map((btn) => ({
      type: 'reply',
      reply: {
        id: btn.id,
        title: btn.title.substring(0, 20),
      },
    }));

    const messageBody: any = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: {
          text: bodyText,
        },
        action: {
          buttons: buttonObjects,
        },
      },
    };

    if (headerText) {
      messageBody.interactive.header = {
        type: 'text',
        text: headerText,
      };
    }

    const response = await axios.post(WHATSAPP_API_URL, messageBody, {
      headers: {
        'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  } catch (error: any) {
    console.error('Error sending interactive buttons:', error.response?.data || error.message);
    throw error;
  }
}

export async function sendInteractiveList(to: string, headerText: string, bodyText: string, buttonText: string, sections: { title: string, rows: { id: string, title: string, description?: string }[] }[]) {
  try {
    const formattedSections = sections.map(section => ({
      title: section.title.substring(0, 24),
      rows: section.rows.slice(0, 10).map(row => ({
        id: row.id,
        title: row.title.substring(0, 24),
        description: row.description ? row.description.substring(0, 72) : '',
      })),
    })).slice(0, 10);

    const messageBody = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'interactive',
      interactive: {
        type: 'list',
        header: {
          type: 'text',
          text: headerText,
        },
        body: {
          text: bodyText,
        },
        action: {
          button: buttonText.substring(0, 20),
          sections: formattedSections,
        },
      },
    };

    const response = await axios.post(WHATSAPP_API_URL, messageBody, {
      headers: {
        'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  } catch (error: any) {
    console.error('Error sending interactive list:', error.response?.data || error.message);
    throw error;
  }
}

export async function downloadMedia(mediaId: string): Promise<Buffer> {
  try {
    const urlResponse = await axios.get(
      `https://graph.facebook.com/v18.0/${mediaId}`,
      {
        headers: {
          'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
        },
      }
    );

    const mediaUrl = urlResponse.data.url;

    const mediaResponse = await axios.get(mediaUrl, {
      headers: {
        'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
      },
      responseType: 'arraybuffer',
    });

    return Buffer.from(mediaResponse.data);
  } catch (error: any) {
    console.error('Error downloading media:', error.response?.data || error.message);
    throw error;
  }
}

export async function markAsRead(messageId: string) {
  try {
    await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      },
      {
        headers: {
          'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (error: any) {
    console.error('Error marking message as read:', error.response?.data || error.message);
  }
}
