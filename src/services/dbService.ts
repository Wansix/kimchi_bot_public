import pool from '../database/db';

export class DbService {
  // 토큰 정보 저장
  async saveToken(metadata: any, contractAddress: string, txHash?: string) {
    // 먼저 contract_address로 토큰이 존재하는지 확인
    const checkQuery = `
      SELECT id FROM tokens WHERE contract_address = $1
    `;
    const existingToken = await pool.query(checkQuery, [contractAddress]);

    // 이미 존재하는 토큰이면 last_tx만 업데이트
    if (existingToken.rows.length > 0) {
      if (txHash) {
        const updateQuery = `
          UPDATE tokens 
          SET last_tx = $1, updated_at = CURRENT_TIMESTAMP
          WHERE contract_address = $2
        `;
        await pool.query(updateQuery, [txHash, contractAddress]);
        console.log(`토큰의 마지막 트랜잭션 업데이트: ${contractAddress} -> ${txHash}`);
      }
      return;
    }

    // 새로운 토큰이면 저장
    const insertQuery = `
      INSERT INTO tokens (name, symbol, image, description, contract_address, last_tx)
      VALUES ($1, $2, $3, $4, $5, $6)
    `;
    
    await pool.query(insertQuery, [
      metadata.name, 
      metadata.symbol, 
      metadata.image, 
      metadata.description, 
      contractAddress,
      txHash || null
    ]);
  }

  // 거래 정보 저장
  async saveTrade(tradeInfo: any) {
    const query = `
      INSERT INTO trades (type, token_id, token_amount, sol_amount)
      VALUES ($1, (SELECT id FROM tokens WHERE symbol = $2), $3, $4)
    `;
    
    await pool.query(query, [tradeInfo.type, tradeInfo.symbol, tradeInfo.amount, 0]);
  }

  // 채팅방 정보 저장
  async saveChatRoom(chatId: number, type: string, title?: string, username?: string, alarm?: boolean) {
    const query = `
      INSERT INTO chat_rooms (chat_id, type, title, user_name, alarm)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (chat_id) DO UPDATE
      SET type = EXCLUDED.type, 
          title = EXCLUDED.title, 
          user_name = EXCLUDED.user_name,
          alarm = EXCLUDED.alarm
    `;
    
    await pool.query(query, [chatId, type, title, username, alarm]);
  }

  // 메시지 저장
  async saveMessage(chatId: number, messageText: string) {
    const query = `
      INSERT INTO messages (chat_id, message_text)
      VALUES ($1, $2)
    `;
    
    await pool.query(query, [chatId, messageText]);
  }

  // 채팅방 목록 조회
  async getChatRooms() {
    const result = await pool.query('SELECT * FROM chat_rooms');
    return result.rows;
  }

  // 채팅방 ID 목록만 조회
  async getChatRoomIds() {
    const result = await pool.query('SELECT chat_id FROM chat_rooms');
    return result.rows.map(room => room.chat_id);
  }

  // 개인 채팅방 ID 목록 조회
  async getPrivateChatIds() {
    const result = await pool.query('SELECT chat_id FROM chat_rooms WHERE type = $1', ['private']);
    return result.rows.map(room => room.chat_id);
  }

  // 그룹 채팅방 ID 목록 조회
  async getGroupChatIds() {
    const result = await pool.query('SELECT chat_id FROM chat_rooms WHERE type IN ($1, $2)', ['group', 'supergroup']);
    return result.rows.map(room => room.chat_id);
  }

  // 채널 ID 목록 조회
  async getChannelIds() {
    const result = await pool.query('SELECT chat_id FROM chat_rooms WHERE type = $1', ['channel']);
    return result.rows.map(room => room.chat_id);
  }

  // 특정 채팅방의 메시지 조회
  async getMessages(chatId: number) {
    const result = await pool.query('SELECT * FROM messages WHERE chat_id = $1 ORDER BY sent_at DESC', [chatId]);
    return result.rows;
  }

  // 토큰 정보 조회
  async getTokenInfo(contractAddress: string) {
    const query = `
      SELECT * FROM tokens WHERE contract_address = $1
    `;
    const result = await pool.query(query, [contractAddress]);
    return result.rows[0];
  }

  async getLatestTx() {
    const query = `
      SELECT last_tx FROM tokens ORDER BY created_at DESC LIMIT 1
    `;
    const result = await pool.query(query);
    return result.rows[0].last_tx;
  }

  async getLatestTxByContractAddress(contractAddress: string) {
    const query = `
      SELECT last_tx FROM tokens WHERE contract_address = $1 ORDER BY created_at DESC LIMIT 1
    `;
    const result = await pool.query(query, [contractAddress]);
    return result.rows[0].last_tx;
  }

  async updateLastTx(contractAddress: string, lastTx: string) {
    const query = `
      UPDATE tokens SET last_tx = $1 WHERE contract_address = $2
    `;
    await pool.query(query, [lastTx, contractAddress]);
  }

  // 전체 latestTx 배열 조회
  async getAllLatestTx() {
    const query = `
      SELECT last_tx FROM tokens ORDER BY created_at DESC
    `;
    const result = await pool.query(query);
    return result.rows.map(row => row.last_tx);
  }

  // chat_rooms의 alarm 값 업데이트
  async updateChatRoomAlarm(chatId: number, alarm: boolean) {
    const query = `
      UPDATE chat_rooms SET alarm = $1 WHERE chat_id = $2
    `;
    await pool.query(query, [alarm, chatId]);
  }

  // chat_id로 채팅방 정보 조회
  async getChatRoom(chatId: number) {
    const result = await pool.query('SELECT * FROM chat_rooms WHERE chat_id = $1', [chatId]);
    return result.rows[0];
  }

  // alarm이 활성화된 채팅방들 조회
  async getAlarmEnabledRooms() {
    const result = await pool.query('SELECT * FROM chat_rooms WHERE alarm = true');
    return result.rows;
  }

  async setGraduate(tokenContract: string, isGraduate: boolean) {
    const query = `
      UPDATE tokens SET is_graduated = $1 WHERE contract_address = $2
    `;
    await pool.query(query, [isGraduate, tokenContract]);
  }

  async setPoolAddress(tokenContract: string, poolAddress: string) {
    const query = `
      UPDATE tokens SET pool_address = $1 WHERE contract_address = $2
    `;
    await pool.query(query, [poolAddress, tokenContract]);
  }

  async getGraduateTokens() {
    const query = `
      SELECT * FROM tokens WHERE is_graduated = true
    `;
    const result = await pool.query(query);
    return result.rows;
  }

  // async updateLastGeckoTradeId(tokenContract: string, geckoTradeId: string) {
  //   const query = `
  //     UPDATE tokens SET last_gecko_trade_id = $1 WHERE contract_address = $2
  //   `;
  //   await pool.query(query, [geckoTradeId, tokenContract]);
  // }

} 