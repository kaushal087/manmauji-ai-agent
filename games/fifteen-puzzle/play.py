from random import choice


SOLVED = list(range(1, 16)) + [0]


def neighbors(index):
    row, col = divmod(index, 4)
    if row > 0:
        yield index - 4
    if row < 3:
        yield index + 4
    if col > 0:
        yield index - 1
    if col < 3:
        yield index + 1


def main():
    board = SOLVED.copy()
    blank = 15
    while board == SOLVED:
        for _ in range(80):
            tile = choice(list(neighbors(blank)))
            board[blank], board[tile] = board[tile], board[blank]
            blank = tile

    moves = 0
    while True:
        for start in range(0, 16, 4):
            print(" ".join(f"{tile or '.':>2}" for tile in board[start:start + 4]))
        if board == SOLVED:
            print(f"Solved in {moves} moves!")
            return
        move = input("Slide a tile (1-15), or q: ").strip().lower()
        if move == "q":
            return
        options = {str(board[i]): i for i in neighbors(blank)}
        if move not in options:
            print("Choose a tile directly next to the blank.")
            continue
        tile = options[move]
        board[blank], board[tile] = board[tile], board[blank]
        blank = tile
        moves += 1


if __name__ == "__main__":
    main()
