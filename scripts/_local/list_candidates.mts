// 列出可装配的 S/A 战法（非主战法、已上架），排除指定 id
import { SKILL_REGISTRY } from '../../src/data/skills';
import { isMainSkill, isLearnableSkillListed, skillGrade } from '../../web/heroes';
const exclude = new Set((process.argv[2] ?? '').split(',').filter(Boolean));
const out = Object.keys(SKILL_REGISTRY).filter((id) => !isMainSkill(id) && isLearnableSkillListed(id) && ['S', 'A'].includes(skillGrade(id)) && !exclude.has(id));
console.log(out.map((id) => `${id}\t${skillGrade(id)}\t${SKILL_REGISTRY[id].type}\t${SKILL_REGISTRY[id].name}`).join('\n'));
