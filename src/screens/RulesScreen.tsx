import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { makeCard } from '../game/deck';
import { useGame } from '../state/GameContext';
import { Screen, SectionTitle } from '../ui/components/common';
import { PlayingCard } from '../ui/components/PlayingCard';
import { colors, radius } from '../ui/theme';

const VALUES: { card: ReturnType<typeof makeCard>; label: string }[] = [
  { card: makeCard('A', 'copas'), label: '1' },
  { card: makeCard('5', 'paus'), label: '2 a 7 = o número' },
  { card: makeCard('Q', 'ouros'), label: 'J, Q, K = 0,5' },
];

export function RulesScreen() {
  const { dispatch } = useGame();
  return (
    <Screen title="Como jogar" onBack={() => dispatch({ type: 'CLOSE_AUX' })}>
      <Text style={styles.lead}>Chega o mais perto possível de 7,5 pontos. Passa disso e estás fora.</Text>

      <SectionTitle>Valor das cartas</SectionTitle>
      <View style={styles.values}>
        {VALUES.map((v) => (
          <View key={v.card.id} style={styles.valueItem}>
            <PlayingCard card={v.card} width={70} />
            <Text style={styles.valueLabel}>{v.label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.p}>Baralho de 40 cartas: Ás a 7, Valete, Dama e Rei, nos quatro naipes. Sem 8, 9, 10 nem jokers.</Text>

      <SectionTitle>A tua vez</SectionTitle>
      <Bullet>Pede cartas uma a uma. A soma é feita automaticamente.</Bullet>
      <Bullet>Para quando quiseres, desde que já tenhas pelo menos a melhor pontuação da mesa (igualar dá desempate). Abaixo disso tens de pedir carta, porque parar era perder de certeza.</Bullet>
      <Bullet>Se és o último e passas toda a gente, paras sozinho: já ganhaste.</Bullet>
      <Bullet>Fizeste 7,5 certinho? Ficas parado com a pontuação máxima.</Bullet>
      <Bullet>Passaste os 7,5? Rebentas e ficas fora da ronda.</Bullet>

      <SectionTitle>Quem ganha</SectionTitle>
      <Bullet>Ganha a pontuação mais alta sem passar 7,5.</Bullet>
      <Bullet>Empate no primeiro lugar? Os empatados jogam um desempate só entre eles, com as mesmas regras e baralho novo. Repete-se até haver um vencedor.</Bullet>
      <Bullet>Se todos os anteriores rebentarem, o último ganha logo sem precisar de jogar (também no desempate).</Bullet>

      <SectionTitle>Ordem de jogo</SectionTitle>
      <Bullet>Na 1.ª ronda a ordem é sorteada ou escolhida por vocês.</Bullet>
      <Bullet>Os lugares ficam fixos, em roda. Começa sempre quem está a seguir a quem ganhou, por isso quem ganha joga em último.</Bullet>
      <Bullet>Sem vencedor, começa a mesma pessoa. Quem volta de uma pausa retoma o seu lugar.</Bullet>

      <SectionTitle>Tempo para jogar (nas salas)</SectionTitle>
      <Bullet>Ao fim de 5 segundos sem jogar aparece uma contagem de 5 a 0. No 0, passa a vez e a pessoa fica em pausa até tocar em “Voltar ao jogo”.</Bullet>
      <Bullet>Sem nenhuma carta, sai dessa ronda e perde-a. Com cartas, fica com os pontos que tem.</Bullet>

      <SectionTitle>Shots</SectionTitle>
      <Bullet>Quem ganha a ronda não bebe. Todos os outros bebem um shot.</Bullet>
      <Bullet>Ronda dupla 🥃🥃: de vez em quando, ao acaso, quem perde bebe 2. Pode desligar-se nas Definições.</Bullet>
      <Bullet>Ronda da morte ☠️: a mais rara, cerca de 1 em cada 20 e só a partir da ronda 10. Quem perde bebe o shot mais forte que houver na mesa. Também se desliga nas Definições.</Bullet>
      <Bullet>Ronda da água 💧: só nas salas, de vez em quando, quem perde bebe água e não conta como shot.</Bullet>
      <Bullet>Nas salas, quem faz 7,5 certos manda alguém beber um shot. Quem cria a sala pode desligar esta regra nas Definições.</Bullet>
      <Bullet>No fim da partida vês o placar com as vitórias e os shots de cada um.</Bullet>

      <View style={styles.tip}>
        <Text style={styles.tipTitle}>Dica</Text>
        <Text style={styles.p}>
          Com 6 ou mais, só um Ás ou uma figura te salvam. O indicador “Risco de rebentar” faz as contas por ti com as cartas que ainda estão no baralho.
        </Text>
      </View>
    </Screen>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.bullet}>
      <Text style={styles.dot}>♦︎</Text>
      <Text style={[styles.p, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.text, fontSize: 18, lineHeight: 26, marginTop: 8 },
  p: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  values: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 12 },
  valueItem: { alignItems: 'center', gap: 8, flex: 1 },
  valueLabel: { color: colors.text, fontSize: 13, textAlign: 'center', fontWeight: '600' },
  bullet: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  dot: { color: colors.bordeauxBright, fontSize: 12, marginTop: 4 },
  tip: { marginTop: 24, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.goldDim, backgroundColor: colors.felt },
  tipTitle: { color: colors.gold, fontWeight: '800', marginBottom: 4 },
});
