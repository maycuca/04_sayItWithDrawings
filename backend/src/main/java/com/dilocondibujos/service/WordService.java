package com.dilocondibujos.service;

import com.dilocondibujos.domain.ErrorCode;
import com.dilocondibujos.domain.GameException;
import com.dilocondibujos.domain.Word;
import com.dilocondibujos.repository.WordRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class WordService {

    private final WordRepository wordRepository;

    public WordService(WordRepository wordRepository) {
        this.wordRepository = wordRepository;
    }

    public List<Word> getAllWords() {
        return wordRepository.findAll();
    }

    public long countWords() {
        return wordRepository.count();
    }

    public Word pickNextWord(Set<Long> usedWordIds, Long lastWordId) {
        List<Word> allWords = wordRepository.findAll();
        if (allWords.isEmpty()) {
            throw new GameException(ErrorCode.INTERNAL_ERROR, "El banco de palabras está vacío.");
        }

        List<Word> candidates = allWords.stream()
                .filter(word -> !usedWordIds.contains(word.id()))
                .toList();

        if (candidates.isEmpty()) {
            usedWordIds.clear();
            candidates = allWords.stream()
                    .filter(word -> allWords.size() == 1 || !Objects.equals(word.id(), lastWordId))
                    .toList();
        }

        Word selected = candidates.get(ThreadLocalRandom.current().nextInt(candidates.size()));
        usedWordIds.add(selected.id());
        return selected;
    }
}
