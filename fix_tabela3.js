const fs = require('fs');

const filePath = 'C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx';
const content = fs.readFileSync(filePath, 'utf8');

// Find the block
const start = content.indexOf("{/* Ida e volta: s");
if (start === -1) {
    console.error("Block not found");
    process.exit(1);
}

const endIdx = content.indexOf("})}", content.indexOf("})}", content.indexOf("})}", content.indexOf("})}", content.indexOf("})}", start)));
if (endIdx === -1) {
    console.error("End not found");
    process.exit(1);
}

const endIdx2 = content.indexOf("})}", start + 5000); // Find the matching one
if (endIdx2 === -1) {
    console.error("End not found");
    process.exit(1);
}

// Let's find the right end by looking for the pattern: )} followed by the next section
const searchFrom = content.indexOf("{tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (", content.indexOf("{/* Ida e volta: s"));
if (searchFrom === -1) {
    console.error("Condition not found");
    process.exit(1);
}

const endIdx2 = content.indexOf("})}", searchFrom);
if (endIdx2 === -1) {
    console.error("End not found after condition");
    process.exit(1);
}
const endIdxFinal = endIdx2 + 3;

const startMarker = "{/* Ida e volta: s";
const startIdx = content.indexOf(startMarker);
if (startIdx === -1) {
    console.error("Start marker not found");
    process.exit(1);
}

// Find the end of the block by looking for the pattern that closes the conditional
let braceCount = 0;
let inJsx = false;
let endIdxFinal = -1;
for (let i = content.indexOf("{tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (", content.indexOf("{/* Ida e volta: s")); i < content.length; i++) {
    const ch = content[i];
    if (ch === '{' && !inJsx) braceCount++;
    else if (ch === '}' && !inJsx) braceCount--;
    else if (ch === '<' && content[i+1] !== '/' && content[i+1] !== '*') inJsx = true;
    else if (ch === '>' && inJsx) inJsx = false;
    
    if (braceCount === 0 && i > content.indexOf("{tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (")) {
        endIdxFinal = i + 1;
        break;
    }
}

if (endIdxFinal === -1) {
    console.error("Could not find matching brace");
    process.exit(1);
}

const startMarker2 = "{/* Ida e volta: s";
const startIdx2 = content.indexOf(startMarker2);
const oldBlock = content.substring(startIdx2, endIdxFinal);

console.log("Replacing block from", startIdx2, "to", endIdxFinal);

const newBlock = `{/* Ida e volta: decidido pela config da loja (freteIdaEVoltaAtivo), não pelo cliente. */}
                    {tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (
                      <p className="text-xs text-ecom-muted mt-2">
                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).
                        O frete será cobrado em dobro (ida + volta).
                      </p>
                    )}`;

const newContent = content.substring(0, content.indexOf("{/* Ida e volta: s")) + newBlock + content.substring(content.indexOf("{/* Ida e volta: s") + oldBlock.length);

fs.writeFileSync('C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx', newContent, 'utf8');
console.log("Done");