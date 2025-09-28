import * as dotenv from 'dotenv';
import * as readline from 'readline';
import * as cron from 'node-cron';
import { BotService } from './services/botService';
import { messageHandler } from './handlers/messageHandler';
import { DbService } from './services/dbService';
import { chatInfo } from './config/chatInfo';
import { pollParsingGraduateTx, pollTransactions } from './solanaAPI/solanaApi';

// 환경 변수 로드
dotenv.config();
const myChatId = process.env.MY_CHAT_ID ? parseInt(process.env.MY_CHAT_ID) : 0;

// 봇 시작 중 인사말 전송 방지 플래그
let isBotStarting = true;
global.isBotStarting = true;

// 봇 토큰 확인
const token = process.env.TEST_TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN;

export const envName = process.env.TEST_TELEGRAM_BOT_TOKEN ? "local" : "prod";
console.log("envName: ", envName);
console.log("token: ", token ? token.substring(0, 5) + '...' : 'Not set');
if (!token) {
  throw new Error('BOT_TOKEN 또는 TEST_TELEGRAM_BOT_TOKEN 중 하나가 필요합니다!');
}

async function main() {
  const dbService = new DbService();
  const botService = new BotService(token as string, myChatId);
  const bot = botService.getBot();

  // DB에서 저장된 채팅방 ID들을 불러와서 chatInfo에 추가
  const savedChatIds = await dbService.getChatRoomIds();
  console.log('저장된 채팅방 ID들:', savedChatIds);

  const savedChatRooms = await dbService.getChatRooms();
  console.log('저장된 채팅방 정보들:', savedChatRooms);

  

  // 각 채팅방의 상세 정보를 가져와서 chatInfo에 추가
  for (const chatId of savedChatIds) {
    try {
      const chatData = await bot.telegram.getChat(chatId);
      console.log(`채팅방 정보 로드: ${chatId}`);
      // chatInfo Map에 추가
      chatInfo.set(chatId, {
        type: chatData.type,
        title: 'title' in chatData ? chatData.title : undefined,
        username: 'username' in chatData ? chatData.username : undefined,
        alarm: savedChatRooms.find(room => room.chat_id === chatId)?.alarm || false
      });
    } catch (error) {
      console.error(`채팅방 정보 로드 실패 (${chatId}):`, error);

    }
  }

  console.log("chatInfo: ", chatInfo);

  // 메시지 핸들러 설정
  bot.on('message', messageHandler);

  // // 터미널 입력을 받기 위한 readline 인터페이스 생성
  // const rl = readline.createInterface({
  //   input: process.stdin,
  //   output: process.stdout
  // });

  // // 터미널 입력 처리
  // rl.setPrompt('입력: ');
  // rl.prompt();

  // rl.on('line', async (input) => {
  //   if (input.trim()) {
  //     await botService.broadcastMessage(input);
  //   }
  //   rl.prompt();
  // });

  // 봇 시작
  console.log('봇을 시작합니다...');
  
  // 5초마다 pollTransactions 실행
  cron.schedule('*/1 * * * *', async () => {
    console.log('트랜잭션 폴링 시작...');
    let retryCount = 0;
    const maxRetries = 3;
    
    while (retryCount < maxRetries) {
      try {
          // await pollTransactions(botService);
          // await pollParsingGraduateTx(botService);

        Promise.all([
          pollTransactions(botService),
          pollParsingGraduateTx(botService)
        ]);
        break; // 성공하면 루프 종료
      } catch (error) {
        retryCount++;
        console.error(`트랜잭션 폴링 실패 (시도 ${retryCount}/${maxRetries}):`, error);
        
        if (retryCount === maxRetries) {
          console.error('최대 재시도 횟수 초과. 다음 스케줄까지 대기합니다.');
        } else {
          // 5초 대기 후 재시도
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
    }
  });
  
  try {
    await bot.launch();
    console.log('봇이 성공적으로 시작되었습니다!');
    console.log('봇 토큰:', token ? token.substring(0, 5) + '...' : 'Not set');
    console.log('봇이 실행 중입니다. 종료하려면 Ctrl+C를 누르세요.');
    console.log('메시지를 입력하면 모든 채팅방에 전송됩니다.');
    
    // 봇 시작 완료 후 인사말 전송 활성화
    isBotStarting = false;
    global.isBotStarting = false;
  } catch (err) {
    console.error('봇 시작 중 오류가 발생했습니다:', err);
    process.exit(1);
  }



  // // 종료 시그널 핸들러
  // process.once('SIGINT', () => {
  //   console.log('봇을 종료합니다...');
  //   rl.close();
  //   bot.stop('SIGINT');
  // });
  // process.once('SIGTERM', () => {
  //   console.log('봇을 종료합니다...');
  //   rl.close();
  //   bot.stop('SIGTERM');
  // });
}

// 메인 함수 실행
main().catch((err) => {
  console.error('프로그램 실행 중 오류 발생:', err);
  process.exit(1);
}); 