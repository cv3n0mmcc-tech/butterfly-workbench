import type { ComplianceFinding, ComplianceReport } from "./types";

interface RuleDefinition {
  category: ComplianceFinding["category"];
  severity: ComplianceFinding["severity"];
  pattern: RegExp;
  reason: string;
  suggestion: string;
}

const COMPLIANCE_RULES: RuleDefinition[] = [
  {
    category: "extreme_word",
    severity: "high",
    pattern: /全网最低|全网第一|销量第一|行业第一|国家级|世界级|顶级奢华|独一无二|绝无仅有|100%|绝对保真|永久不褪色/g,
    reason: "触犯小红书绝对化/极限广告违禁词，易导致笔记限流或审核驳回",
    suggestion: "改为具体细节感受，如“百元价位质感很惊喜”“博物馆级防紫外线玻璃，长久留住色泽”",
  },
  {
    category: "extreme_word",
    severity: "medium",
    pattern: /最(?:便宜|划算|低价|顶级|完美|无敌|强|牛)/g,
    reason: "含“最+形容词”绝对化推销表述，存在广告法与平台限流风险",
    suggestion: "将“最…”替换为“超乎预期”“私心很偏爱的一款”等主观种草表达",
  },
  {
    category: "wildlife_risk",
    severity: "high",
    pattern: /野生捕捉|野外抓捕|野外捕捉|野生采捕|(?<!非)国家(?:重点)?保护(?:野生)?动物|(?<!非|非重点)保护物种|一级保护|二级保护|走私稀有|活体捕杀/g,
    reason: "涉及野生保护动物采捕高危敏感词，在小红书标本类目极易触发封禁下架",
    suggestion: "严禁提及野外捕捉或保护物种，请明确标注“正规人工繁育农场出品 / 非保护物种”",
  },
  {
    category: "platform_ inducement",
    severity: "medium",
    pattern: /加我微信|私信领福利|VX[:：]|薇信|淘宝搜|闲鱼搜/g,
    reason: "含站外导流诱导敏感词，易触发小红书商业导流限流",
    suggestion: "移除直白站外导流词，优先通过小红书店铺组件或评论区自然互动承接",
  },
];

const CAPTIVE_BRED_PATTERN = /人工繁育|非保护|合法繁育|人工养殖|合规繁育/;

export function scanCompliance(
  text: string,
  productComplianceNote = "人工繁育非保护物种，合法合规流通"
): ComplianceReport {
  const normalized = text || "";
  const findings: ComplianceFinding[] = [];
  const seen = new Set<string>();

  for (const rule of COMPLIANCE_RULES) {
    const matches = normalized.matchAll(rule.pattern);
    for (const match of matches) {
      const matchedText = match[0];
      const dedupeKey = `${rule.category}:${matchedText}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      findings.push({
        category: rule.category,
        severity: rule.severity,
        matchedText,
        reason: rule.reason,
        suggestion: rule.suggestion,
      });
    }
  }

  const hasCaptiveBredNote = CAPTIVE_BRED_PATTERN.test(normalized);
  const hasHighSeverity = findings.some((f) => f.severity === "high");

  return {
    isClean: !hasHighSeverity && findings.length === 0 && hasCaptiveBredNote,
    hasCaptiveBredNote,
    findings,
    captiveBredSuggestion: `（注：标本源自正规${productComplianceNote}）`,
  };
}
