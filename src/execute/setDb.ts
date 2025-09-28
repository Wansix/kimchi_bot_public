import { DbService } from "../services/dbService";

// 환경변수에서 토큰 정보를 가져오거나 빈 배열로 설정
const graduateTokens = process.env.GRADUATE_TOKENS ? JSON.parse(process.env.GRADUATE_TOKENS) : [];


const setDB = async () => {
  const dbService = new DbService();

  for (const item of graduateTokens) {
    await dbService.setGraduate(item.contractAddress, true);
    await dbService.setPoolAddress(item.contractAddress, item.poolAddress);

    console.log(`${item.contractAddress} 처리 완료`);
  }
}

setDB();