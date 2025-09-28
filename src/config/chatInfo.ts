// 채팅방 정보를 저장할 Map (ID -> 타입)
export const chatInfo = new Map<number, { 
  type: string; 
  title?: string; 
  username?: string; 
  alarm?: boolean;
}>(); 