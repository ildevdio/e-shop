const fs = require('fs');

const filePath = 'C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx';
const content = fs.readFileSync(filePath, 'utf8');

const searchStr = '{tipoEntrega === \'Entrega\' && config.freteAtivo && config.freteIdaEVoltaAtivo && (';
const conditionIdx = content.indexOf(searchStr);
if (conditionIdx === -1) {
    console.error("Condition not found");
    process.exit(1);
}

const divIdx = content.indexOf('<div>', searchStr.length + content.indexOf(searchStr));
if (divStart === -1) {
    console.error("div not found");
    process.exit(1);
}

let braceCount = 0;
let inJsx = false;
let endIdx = -1;
for (let i = divIdx; i < content.length; i++) {
    const ch = content[i];
    const next = content[i+1];
    
    if (content[i] === '{' && !inJsx) braceCount++;
    else if (content[i] === '}' && !inJsx) braceCount--;
    else if (content[i] === '<' && content[i+1] !== '/' && content[i+1] !== '*') inJsx = true;
    else if (content[i] === '>' && inJsx) inJsx = false;
    
    if (braceCount === 0 && i > content.indexOf('<div>', content.indexOf(searchStr))) {
        endIdx = i + 1;
        break;
    }
}

if (endIdx === -1) {
    console.error("Could not find end");
    process.exit(1);
}

const divIdx = content.indexOf('<div>', content.indexOf(searchStr));
const oldBlock = content.substring(divIdx, endIdx);
console.log("Replacing block length:", oldBlock.length);

const newBlock = `<p className="text-xs text-ecom-muted mt-2">
                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).
                        O frete será cobrado em dobro (ida + volta).
                      </p>`;

const newContent = content.substring(0, divIdx) + newBlock + content.substring(divIdx + oldBlock.length);

fs.writeFileSync('C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx', newContent, 'utf8');
console.log("Done");