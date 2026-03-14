// ============================================================
// WorkFlow AI — Chat IPC Handlers
// Handles: CHAT_SEND (streaming), CHAT_HISTORY
// ============================================================

import { ipcMain } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import { IPC_CHANNELS, type ChatMessage } from '../../shared/types';
import { chatWithContext } from '../claude-api';
import {
  saveChatMessage,
  getChatHistory,
  getSettings,
} from '../database';
import { sendToRenderer, getRecentContext } from './index';

/**
 * Registers all chat-related IPC handlers.
 * CHAT_SEND drives a streaming response pipeline via Claude; each
 * chunk is forwarded to the renderer as it arrives.
 */
export function registerChatHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.CHAT_SEND,
    async (_event, userMessage: string) => {
      try {
        const settings = getSettings();
        const history = getChatHistory(20);
        const recentContext = getRecentContext();
        const screenContext =
          recentContext.length > 0
            ? recentContext[recentContext.length - 1] ?? ''
            : '';

        // Save user message
        const userMsg: ChatMessage = {
          id: uuidv4(),
          role: 'user',
          content: userMessage,
          timestamp: new Date().toISOString(),
          hadScreenContext: !!screenContext,
        };
        saveChatMessage(userMsg);

        // Stream response from Claude
        const generator = chatWithContext(
          userMessage,
          screenContext,
          history,
          settings.claudeModel,
        );

        let fullResponse = '';
        for await (const chunk of generator) {
          fullResponse += chunk;
          sendToRenderer(IPC_CHANNELS.CHAT_STREAM_CHUNK, chunk);
        }

        sendToRenderer(IPC_CHANNELS.CHAT_STREAM_END);

        // Save assistant response
        const assistantMsg: ChatMessage = {
          id: uuidv4(),
          role: 'assistant',
          content: fullResponse,
          timestamp: new Date().toISOString(),
          hadScreenContext: !!screenContext,
        };
        saveChatMessage(assistantMsg);

        return { success: true, messageId: assistantMsg.id };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[IpcHandlers] CHAT_SEND error:', message);
        sendToRenderer(IPC_CHANNELS.CHAT_STREAM_END);
        return { success: false, error: message };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.CHAT_HISTORY,
    async (_event, limit: number = 50) => {
      try {
        return getChatHistory(limit);
      } catch (err) {
        console.error('[IpcHandlers] CHAT_HISTORY error:', err);
        return [];
      }
    },
  );
}
