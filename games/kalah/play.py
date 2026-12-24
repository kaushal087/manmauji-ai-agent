PITS = (range(6), range(7, 13))
STORES = (6, 13)


def show(board):
    print("         P2:  6  5  4  3  2  1")
    print("             " + " ".join(f"{board[i]:2}" for i in reversed(PITS[1])))
    print(f"P2 store: {board[13]:2}                   P1 store: {board[6]:2}")
    print("             " + " ".join(f"{board[i]:2}" for i in PITS[0]))
    print("         P1:  1  2  3  4  5  6")


def main():
    board = [4] * 6 + [0] + [4] * 6 + [0]
    player = 0
    while True:
        show(board)
        move = input(f"Player {player + 1}, choose a pit (1-6), or q: ").strip().lower()
        if move == "q":
            return
        if len(move) != 1 or move not in "123456":
            print("Choose a pit from 1 to 6.")
            continue
        i = PITS[player][int(move) - 1]
        stones = board[i]
        if not stones:
            print("That pit is empty.")
            continue
        board[i] = 0
        while stones:
            i = (i + 1) % len(board)
            if i != STORES[1 - player]:
                board[i] += 1
                stones -= 1

        if i in PITS[player] and board[i] == 1 and board[12 - i]:
            board[STORES[player]] += 1 + board[12 - i]
            board[i] = board[12 - i] = 0

        if any(not any(board[pit] for pit in side) for side in PITS):
            for side, store in zip(PITS, STORES):
                for pit in side:
                    board[store] += board[pit]
                    board[pit] = 0
            show(board)
            p1, p2 = (board[store] for store in STORES)
            print("Draw." if p1 == p2 else f"Player {1 if p1 > p2 else 2} wins!")
            return
        if i == STORES[player]:
            print("Your last stone landed in your store. Take another turn.")
        else:
            player = 1 - player


if __name__ == "__main__":
    main()
