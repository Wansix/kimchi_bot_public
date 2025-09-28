import { Context } from 'telegraf';
import { chatInfo } from '../config/chatInfo';
import { DbService } from '../services/dbService';

const dbService = new DbService();

// 봇 시작 중 인사말 전송 방지 플래그 (index.ts에서 설정됨)
declare global {
  var isBotStarting: boolean;
}

export const messageHandler = async (ctx: Context) => {
  const message = ctx.message;

  console.log("message", message);

  console.log("ctx : ", ctx);
  
  // 채팅방 정보 저장
  if (ctx.chat) {
    // 이미 DB에 저장되어 있는지 확인
    const chatRoom = await dbService.getChatRoom(ctx.chat.id);
    // console.log("chatRoom: ", chatRoom);
    if (!chatRoom) {
      const chatType = ctx.chat.type;
      const chatTitle = 'title' in ctx.chat ? ctx.chat.title : undefined;
      const chatUsername = 'username' in ctx.chat ? ctx.chat.username : undefined;

      // 메모리에 저장
      chatInfo.set(ctx.chat.id, {
        type: chatType,
        title: chatTitle,
        username: chatUsername,
        alarm: false
      });

      // 데이터베이스에 저장
      await dbService.saveChatRoom(ctx.chat.id, chatType, chatTitle, chatUsername, false);

      console.log('새로운 채팅방이 추가되었습니다:');
      console.log('- ID:', ctx.chat.id);
      console.log('- 타입:', chatType);
      if (chatTitle) console.log('- 제목:', chatTitle);
      if (chatUsername) console.log('- 사용자명:', chatUsername);
      console.log('------------------------');

      // 봇 시작 중이 아닐 때만 인사말 전송
      if (!global.isBotStarting) {
        // 인사말 전송
        await ctx.reply(
          '🥬 김치봇에 오신 것을 환영합니다!\n\n' +
          '🥬 우리는 김장단, 김치밈펀의 *비공식* 팬클럽 토큰입니다.\n\n' +
          'KOREA 밈놀이터 김치밈펀, 여기 팬들 모여라~\n\n' +
          '우리의 목적은 하나예요.\n웃기거나, 절여지거나.\n\n' +
          '가볍게 밈을 만들면서 놀아봐요\nhttps://www.kimchimeme.fun/ko\n\n' +
          '/help 를 입력하면 사용 가능한 명령어를 볼 수 있습니다.'
        );
      }
    }
  }
  
  // help 명령어 처리
  if (message && 'text' in message && message.text === '/help') {
    await ctx.reply(
      `\u{1F4AC} 사용 가능한 명령어 안내\n\n` +
      `/help - 명령어 안내\n` +
      `/alarmOn - 김치봇 알람 켜기\n` +
      `/alarmOff - 김치봇 알람 끄기\n`
    );
    return;
  }
  
  // /alarm_on 명령어 처리
  if (message && 'text' in message && message.text === '/alarmOn') {
    if (ctx.chat) {
      const chatRoom = await dbService.getChatRoom(ctx.chat.id);
      if (chatRoom) {
        const existingInfo = chatInfo.get(ctx.chat.id);
        if (existingInfo && existingInfo.alarm === true) {
          await ctx.reply('이미 알람이 활성화되어 있습니다!');

          if(chatRoom.alarm === false) {
            await dbService.updateChatRoomAlarm(ctx.chat.id, true);
          }
        } else {
          chatInfo.set(ctx.chat.id, { type: chatRoom.type, title: chatRoom.title, username: chatRoom.username, alarm: true });
          await dbService.updateChatRoomAlarm(ctx.chat.id, true);
          await ctx.reply('🥬 김치봇 알람이 활성화되었습니다!');
        }
      } 
    }
    return;
  }
  
  // /alarm_off 명령어 처리
  if (message && 'text' in message && message.text === '/alarmOff') {
    if (ctx.chat) {
      const chatRoom = await dbService.getChatRoom(ctx.chat.id);
      if (chatRoom) {
        const existingInfo = chatInfo.get(ctx.chat.id);
        if (existingInfo && existingInfo.alarm === false) {
          await ctx.reply('이미 알람이 비활성화되어 있습니다!');

          // DB가 true인 경우에만 동기화
          if(chatRoom.alarm === true) {
            await dbService.updateChatRoomAlarm(ctx.chat.id, false);
          }
        } else {
          // Map이 true이거나 없는 경우에만 Map 업데이트
          chatInfo.set(ctx.chat.id, { type: chatRoom.type, title: chatRoom.title, username: chatRoom.username, alarm: false });
          await dbService.updateChatRoomAlarm(ctx.chat.id, false);
          await ctx.reply('🥬 김치봇 알람이 비활성화되었습니다!');
        }
      }
    }
    return;
  }
  
  if (ctx.message && 'new_chat_members' in ctx.message) {
    const newMembers = ctx.message.new_chat_members;
    for (const member of newMembers) {
      // if (member.is_bot) continue;
      await ctx.reply(
        `🥬 김치밈펀방에 오신 것을 환영합니다!!\n\n` +
        '🥬 우리는 김장단, 김치밈펀의 *비공식* 팬클럽 토큰입니다.\n\n' +
        'KOREA 밈놀이터 김치밈펀, 여기 팬들 모여라~\n\n' +
        '우리의 목적은 하나예요.\n웃기거나, 절여지거나.\n\n' +
        '가볍게 밈을 만들면서 놀아봐요\nhttps://www.kimchimeme.fun/ko\n\n' +
        '/help 를 입력하면 사용 가능한 명령어를 볼 수 있습니다.'
      );
    }
  }
  
  // // 텍스트 메시지인 경우에만 에코
  // if (message && 'text' in message) {
  //   await ctx.reply(message.text);
  // }
}; 