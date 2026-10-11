$content = [System.IO.File]::ReadAllText("C:\Users\geral\Desktop\Projetos\CLIENTES\Multigranno\FocusEshop.Ui\src\pages\Tabela.tsx")
$content = $content -replace 'Ida e volta: só faz sentido quando há deslocamento até o cliente', 'Ida e volta: decidido pela config da loja (freteIdaEVoltaAtivo), não pelo cliente'
$content = $content -replace "tipoEntrega === 'Entrega' && config.freteAtivo && \(", "tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && ("
[System.IO.File]::WriteAllText("C:\Users\geral\Desktop\Projetos\CLIENTES\Multigranno\FocusEshop.Ui\src\pages\Tabela.tsx", $content)
Write-Output "Done"