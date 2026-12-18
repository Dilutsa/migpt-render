/**
 * 适配小爱音箱 Play 增强版 (L05C) 的 MiGPT 配置
 * 所有敏感信息均通过 Render 环境变量注入，请勿在此文件硬编码账号、密码或 API Key
 */
export default {
  bot: {
    name: process.env.BOT_NAME || "小爱AI",
    profile:
      process.env.BOT_PROFILE ||
      "你是一个聪明、简洁、口语化的中文语音助手。回答尽量简短自然，控制在3到5句话以内，不要输出Markdown符号，方便音箱朗读。",
  },
  master: {
    name: process.env.MASTER_NAME || "主人",
    profile: process.env.MASTER_PROFILE || "音箱的主人。",
  },
  speaker: {
    // 小米账号数字 ID（不是手机号）
    userId: process.env.MI_USER_ID || "",
    // 小米账号密码（如已配置 MI_PASS_TOKEN，可留空）
    password: process.env.MI_PASSWORD || "",
    // 米家 App 中显示的小爱音箱名称，例如：小爱音箱Play增强版
    did: process.env.MI_DID || "",
    // L05C 固件无法准确返回播放状态，必须关闭流式响应
    streamResponse: false,
    // 触发 AI 回答的关键词前缀（喊“小爱同学，请问...”即可触发）
    callAIKeywords: ["请", "帮我", "问一下", "查一下", "告诉我"],
    // L05C 不支持免唤醒连续对话，保持为空
    wakeUpKeywords: [],
    exitKeywords: ["闭嘴", "退出"],
    onAIAsking: ["让我思考一下"],
    onAIReplied: [],
    onAIError: ["啊哦，网络开小差了，稍后再试试吧"],
    checkInterval: 1000,
    checkTTSStatusAfter: 3,
    ttsFallbackTimeout: 10 * 1000,
    debug: process.env.DEBUG === "true",
  },
};
