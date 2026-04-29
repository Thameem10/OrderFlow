import axios from 'axios';
import FormData from 'form-data';
import { config } from './config.js';

const API_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION || 'v25.0';
const WHATSAPP_API_URL = `https://graph.facebook.com/${API_VERSION}/${config.whatsapp.phoneNumberId}/messages`;

export async function sendMessage(to: any, message: any) {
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
                    'Authorization': `Bearer ${config.whatsapp.token}`,
                    'Content-Type': 'application/json',
                },
                timeout: 15000,
            }
        );
        return response.data;
    } catch (error: any) {
        console.error('Error sending WhatsApp message:', error.response?.data || error.message);
        throw error;
    }
}

export async function sendImage(to: any, media: any, caption?: string) {
    try {
        const imageObject: any = {};
        if (typeof media === 'string' && media.startsWith('http')) {
            imageObject.link = media;
        } else {
            imageObject.id = media;
        }

        const messageBody: any = {
            messaging_product: 'whatsapp',
            to: to,
            type: 'image',
            image: imageObject,
        };

        if (caption) {
            messageBody.image.caption = caption;
        }

        const response = await axios.post(WHATSAPP_API_URL, messageBody, {
            headers: {
                'Authorization': `Bearer ${config.whatsapp.token}`,
                'Content-Type': 'application/json',
            },
        });
        return response.data;
    } catch (error: any) {
        console.error('Error sending image:', error.response?.data || error.message);
        throw error;
    }
}

export async function uploadMedia(fileBuffer: Buffer, fileName: string, fileType: string) {
    try {
        const formData = new FormData();
        formData.append('file', fileBuffer, {
            filename: fileName,
            contentType: fileType,
        });
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', fileType);

        const response = await axios.post(
            `https://graph.facebook.com/${API_VERSION}/${config.whatsapp.phoneNumberId}/media`,
            formData,
            {
                headers: {
                    ...formData.getHeaders(),
                    'Authorization': `Bearer ${config.whatsapp.token}`,
                },
                timeout: 15000,
            }
        );

        return response.data.id;
    } catch (error: any) {
        console.error('Error uploading media:', error.response?.data || error.message);
        throw error;
    }
}

export async function sendInteractiveButtons(to: any, bodyText: any, buttons: any, headerText: any = null) {
    try {
        const buttonObjects = buttons.slice(0, 3).map((btn: any) => {
            const id = btn.id || btn.reply?.id;
            const title = (btn.title || btn.reply?.title || '').toString().substring(0, 20);
            
            return {
                type: 'reply',
                reply: { id, title },
            };
        });

        const interactive: any = {
            type: 'button',
            body: {
                text: bodyText,
            },
            action: {
                buttons: buttonObjects,
            },
        };

        if (headerText) {
            interactive.header = {
                type: 'text',
                text: headerText,
            };
        }

        const messageBody = {
            messaging_product: 'whatsapp',
            to: to,
            type: 'interactive',
            interactive,
        };

        const response = await axios.post(WHATSAPP_API_URL, messageBody, {
            headers: {
                'Authorization': `Bearer ${config.whatsapp.token}`,
                'Content-Type': 'application/json',
            },
        });
        return response.data;
    } catch (error: any) {
        console.error('Error sending interactive buttons:', error.response?.data || error.message);
        throw error;
    }
}

export async function sendInteractiveList(to: any, headerText: any, bodyText: any, buttonText: any, sections: any) {
    try {
        const formattedSections = sections.map((section: any) => ({
            title: section.title.substring(0, 24),
            rows: section.rows.slice(0, 10).map((row: any) => ({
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
                'Authorization': `Bearer ${config.whatsapp.token}`,
                'Content-Type': 'application/json',
            },
        });
        return response.data;
    } catch (error: any) {
        console.error('Error sending interactive list:', error.response?.data || error.message);
        throw error;
    }
}

export async function downloadMedia(mediaId: any) {
    try {
        const urlResponse = await axios.get(
            `https://graph.facebook.com/${API_VERSION}/${mediaId}`,
            {
                headers: {
                    'Authorization': `Bearer ${config.whatsapp.token}`,
                },
                timeout: 15000,
            }
        );

        const mediaUrl = urlResponse.data.url;

        const mediaResponse = await axios.get(mediaUrl, {
            headers: {
                'Authorization': `Bearer ${config.whatsapp.token}`,
            },
            responseType: 'arraybuffer',
            timeout: 15000,
        });

        return Buffer.from(mediaResponse.data);
    } catch (error: any) {
        console.error('Error downloading media:', error.response?.data || error.message);
        throw error;
    }
}

export async function markAsRead(messageId: any) {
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
                    'Authorization': `Bearer ${config.whatsapp.token}`,
                    'Content-Type': 'application/json',
                },
                timeout: 15000,
            }
        );
    } catch (error: any) {
        console.error('Error marking message as read:', error.response?.data || error.message);
    }
}
