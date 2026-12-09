import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/shared/widgets/form_kit.dart';

void main() {
  test('onTextChanged ignores cursor moves, fires on text edits', () {
    final c = TextEditingController(text: 'abc');
    var calls = 0;
    onTextChanged(c, () => calls++);

    c.selection = const TextSelection.collapsed(offset: 1);
    expect(calls, 0);

    c.text = 'abcd';
    expect(calls, 1);

    c.selection = const TextSelection.collapsed(offset: 0);
    expect(calls, 1);
    c.dispose();
  });
}
