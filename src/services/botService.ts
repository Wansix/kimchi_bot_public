import { Telegraf } from 'telegraf';
import { chatInfo } from '../config/chatInfo';
import { DbService } from './dbService';
import { envName } from '..';

type ParseMode = 'HTML' | 'Markdown' | 'MarkdownV2';

interface MessageOptions {
  parse_mode?: ParseMode;
  link_preview_options?: { is_disabled: boolean };
}

export class BotService {
  private bot: Telegraf;
  private myChatId: number;
  public dbService: DbService;

  constructor(token: string, myChatId: number) {
    this.bot = new Telegraf(token);
    this.myChatId = myChatId;
    this.dbService = new DbService();
  }

  async initChatInfo() {
    const _chatInfo = await this.bot.telegram.getChat(this.myChatId);
    console.log("chatInfo", _chatInfo);
    chatInfo.set(this.myChatId, {
      type: _chatInfo.type,
      title: 'title' in _chatInfo ? _chatInfo.title : undefined,
      username: 'username' in _chatInfo ? _chatInfo.username : undefined
    });
    console.log("init chatInfos", chatInfo);
  }

  async broadcastMessage(message: string, options?: MessageOptions) {
    console.log('브로드캐스트 시작:', message);
    console.log('전송할 채팅방 수:', chatInfo.size);
    
    for (const [chatId, info] of chatInfo.entries()) {
      try {
        if(info.alarm === false) {
          console.log(`envName: ${envName} 알람이 비활성화된 채팅방입니다. (${chatId})`);
          continue;
        }
        
        // 이미지 URL이 있는 경우
        const imageMatch = message.match(/<img src="([^"]+)"/);
        if (imageMatch) {
          const imageUrl = imageMatch[1];
          const textMessage = message.replace(/<img src="[^"]+">\n/, '');
          
          // 이미지와 텍스트를 함께 전송
          await this.bot.telegram.sendPhoto(chatId, imageUrl, {
            caption: textMessage,
            ...options,
            parse_mode: 'HTML'
          });
        } else {
          // 일반 텍스트 메시지 전송
          await this.bot.telegram.sendMessage(chatId, message, {
            ...options,
            link_preview_options: { is_disabled: true }
          });
        }
        console.log(`메시지 전송 성공: ${chatId} (${info.type})`);
      } catch (error) {
        console.error(`메시지 전송 실패 (${chatId}):`, error);
      }
    }
  }

  async broadcastMessageWithPhoto(message: string, photoBuffer: Buffer) {
    console.log('이미지 포함 브로드캐스트 시작:', message);
    console.log('전송할 채팅방 수:', chatInfo.size);
    
    for (const [chatId, info] of chatInfo.entries()) {
      try {
        await this.bot.telegram.sendPhoto(chatId, { source: photoBuffer }, {
          caption: message,
          parse_mode: 'HTML'
        });
        console.log(`이미지 포함 메시지 전송 성공: ${chatId} (${info.type})`);
      } catch (error) {
        console.error(`이미지 포함 메시지 전송 실패 (${chatId}):`, error);
      }
    }
  }

  async sendToPrivateChats(message: string) {
    const privateChatIds = await this.dbService.getPrivateChatIds();
    console.log('개인 채팅방 전송 시작:', message);
    console.log('전송할 개인 채팅방 수:', privateChatIds.length);

    for (const chatId of privateChatIds) {
      try {
        await this.bot.telegram.sendMessage(chatId, message);
        console.log(`개인 채팅방 메시지 전송 성공: ${chatId}`);
      } catch (error) {
        console.error(`개인 채팅방 메시지 전송 실패 (${chatId}):`, error);
      }
    }
  }

  async sendToGroupChats(message: string) {
    const groupChatIds = await this.dbService.getGroupChatIds();
    console.log('그룹 채팅방 전송 시작:', message);
    console.log('전송할 그룹 채팅방 수:', groupChatIds.length);

    for (const chatId of groupChatIds) {
      try {
        await this.bot.telegram.sendMessage(chatId, message);
        console.log(`그룹 채팅방 메시지 전송 성공: ${chatId}`);
      } catch (error) {
        console.error(`그룹 채팅방 메시지 전송 실패 (${chatId}):`, error);
      }
    }
  }

  async sendToChannels(message: string) {
    const channelIds = await this.dbService.getChannelIds();
    console.log('채널 전송 시작:', message);
    console.log('전송할 채널 수:', channelIds.length);

    for (const chatId of channelIds) {
      try {
        await this.bot.telegram.sendMessage(chatId, message);
        console.log(`채널 메시지 전송 성공: ${chatId}`);
      } catch (error) {
        console.error(`채널 메시지 전송 실패 (${chatId}):`, error);
      }
    }
  }

  getBot() {
    return this.bot;
  }
} 