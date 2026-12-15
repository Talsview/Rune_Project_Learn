// Arquivos de texto embutidos no app pelo Vite (ex.: o caderno do Colab).
declare module '*?raw' {
  const content: string
  export default content
}
